import SHA256 from "crypto-js/sha256";
import { stableStringify } from "./stableStringify";

export type BlockData = string | Record<string, unknown>;

export type ContractData = {
  temperature: number;
  humidity: number;
};

export type ContractEvaluator = (data: ContractData) => boolean;

export interface BlockMetadata {
  temperature: number;
  humidity: number;
  gps: string;
  isValid: boolean;
}

export interface BlockShape {
  index: number;
  timestamp: string;
  data: BlockData;
  metadata: BlockMetadata;
  previousHash: string;
  hash: string;
}

export interface ValidationResult {
  isValid: boolean;
  brokenIndex: number | null;
}

export type NetworkEventTone = "info" | "success" | "warn";

export interface NetworkEvent {
  tone: NetworkEventTone;
  message: string;
  ts: number;
}

export type ChainUpdateSource = "local-add" | "remote-add" | "replace-chain" | "tamper" | "reset";

export type NetworkMessageType =
  | "HELLO"
  | "PING"
  | "NEW_BLOCK"
  | "REQUEST_CHAIN"
  | "CHAIN_RESPONSE";

interface NetworkMessage {
  type: NetworkMessageType;
  nodeId: string;
  payload?: unknown;
  ts: number;
}

export interface BlockchainOptions {
  nodeId?: string;
  onChainUpdated?: (chain: Block[], source: ChainUpdateSource) => void;
  onNetworkEvent?: (event: NetworkEvent) => void;
  onPeersUpdated?: (count: number) => void;
  onToast?: (message: string) => void;
  contractEvaluator?: ContractEvaluator;
}

const CHANNEL_NAME = "trustflow-p2p";
const NODE_ID_STORAGE_KEY = "trustflow-node-id";
const PING_INTERVAL_MS = 3000;
const PEER_TIMEOUT_MS = 10000;
const CHAIN_RESPONSE_THROTTLE_MS = 2000;

export class Block implements BlockShape {
  index: number;
  timestamp: string;
  data: BlockData;
  metadata: BlockMetadata;
  previousHash: string;
  hash: string;

  constructor(
    index: number,
    timestamp: string,
    data: BlockData,
    previousHash: string,
    metadata: BlockMetadata
  ) {
    this.index = index;
    this.timestamp = timestamp;
    this.data = data;
    this.metadata = metadata;
    this.previousHash = previousHash;
    this.hash = this.calculateHash();
  }

  calculateHash(): string {
    const payload = `${this.index}|${this.timestamp}|${stableStringify(
      this.data
    )}|${stableStringify(this.metadata)}|${this.previousHash}`;
    return SHA256(payload).toString();
  }
}

export class Blockchain {
  chain: Block[];
  private readonly nodeId: string;
  private readonly options: BlockchainOptions;
  private readonly contractEvaluator?: ContractEvaluator;
  private channel: BroadcastChannel | null = null;
  private seenBlockHashes: Set<string>;
  private peers: Map<string, number> = new Map();
  private lastChainResponseAt = 0;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(chain?: Block[], options: BlockchainOptions = {}) {
    this.chain = chain ? chain.map((block) => this.cloneBlock(block)) : [this.createGenesisBlock()];
    this.options = options;
    this.nodeId = options.nodeId ?? this.resolveNodeId();
    this.contractEvaluator = options.contractEvaluator;
    this.seenBlockHashes = new Set(this.chain.map((block) => block.hash));
    this.initChannel();
  }

  private createGenesisBlock(): Block {
    return new Block(0, new Date(0).toISOString(), "Genesis Block", "0", {
      temperature: -30,
      humidity: 45,
      gps: "Origin",
      isValid: true
    });
  }

  getLatestBlock(): Block {
    return this.chain[this.chain.length - 1];
  }

  getNodeId(): string {
    return this.nodeId;
  }

  getPeersCount(): number {
    return this.peers.size;
  }

  smartContractCheck(block: Block): boolean {
    if (this.contractEvaluator) {
      return this.contractEvaluator({
        temperature: block.metadata.temperature,
        humidity: block.metadata.humidity
      });
    }
    return block.metadata.temperature <= -5;
  }

  addBlock(
    data: BlockData,
    metadata: Omit<BlockMetadata, "isValid">,
    onContractEvaluated?: (block: Block) => void
  ): Block {
    const latestBlock = this.getLatestBlock();
    const newBlock = new Block(
      this.chain.length,
      new Date().toISOString(),
      data,
      latestBlock.hash,
      {
        ...metadata,
        isValid: false
      }
    );
    newBlock.metadata.isValid = this.smartContractCheck(newBlock);
    newBlock.hash = newBlock.calculateHash();
    this.chain = [...this.chain, newBlock];
    this.seenBlockHashes.add(newBlock.hash);
    this.broadcastNewBlock(newBlock);
    this.notifyChainUpdated("local-add");
    onContractEvaluated?.(newBlock);
    return newBlock;
  }

  tamperBlock(index: number, data: BlockData, metadata?: Partial<BlockMetadata>): Block {
    if (index < 0 || index >= this.chain.length) {
      throw new Error("Invalid block index for tampering.");
    }

    const target = this.chain[index];
    const nextMetadata = { ...target.metadata, ...metadata };
    const tampered = new Block(target.index, target.timestamp, data, target.previousHash, {
      ...nextMetadata,
      isValid: nextMetadata.isValid
    });
    tampered.metadata.isValid = this.smartContractCheck(tampered);
    tampered.hash = tampered.calculateHash();
    this.chain = this.chain.map((block, blockIndex) =>
      blockIndex === index ? tampered : block
    );
    this.seenBlockHashes.add(tampered.hash);
    this.notifyChainUpdated("tamper");
    return tampered;
  }

  validate(chain: Block[] = this.chain): ValidationResult {
    for (let i = 1; i < chain.length; i += 1) {
      const current = chain[i];
      const previous = chain[i - 1];

      if (current.index !== previous.index + 1) {
        return { isValid: false, brokenIndex: current.index };
      }

      if (current.previousHash !== previous.hash) {
        return { isValid: false, brokenIndex: current.index };
      }

      if (current.hash !== current.calculateHash()) {
        return { isValid: false, brokenIndex: current.index };
      }
    }

    return { isValid: true, brokenIndex: null };
  }

  requestChain(reason = "manual"): void {
    this.sendMessage("REQUEST_CHAIN", { reason, chainLength: this.chain.length });
    this.emitEvent("info", "Requested chain sync.");
  }

  resetChain(): void {
    this.chain = [this.createGenesisBlock()];
    this.seenBlockHashes = new Set(this.chain.map((block) => block.hash));
    this.notifyChainUpdated("reset");
  }

  dispose(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }

    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }

  broadcastNewBlock(block: Block): void {
    this.sendMessage("NEW_BLOCK", { block });
    this.emitEvent("info", `Broadcasted Block #${block.index}.`);
  }

  private initChannel(): void {
    if (typeof BroadcastChannel === "undefined") {
      this.emitEvent("warn", "BroadcastChannel is not available in this browser.");
      return;
    }

    this.channel = new BroadcastChannel(CHANNEL_NAME);
    this.channel.onmessage = (event) => {
      this.handleMessage(event.data as NetworkMessage);
    };

    this.sendMessage("HELLO", { chainLength: this.chain.length });
    this.requestChain("startup");
    this.startPingLoop();
  }

  private startPingLoop(): void {
    if (this.pingTimer) {
      return;
    }

    this.pingTimer = setInterval(() => {
      this.sendMessage("PING");
      this.prunePeers();
    }, PING_INTERVAL_MS);
  }

  private handleMessage(message: NetworkMessage): void {
    if (!message || typeof message !== "object") {
      return;
    }

    if (message.nodeId === this.nodeId) {
      return;
    }

    this.recordPeer(message.nodeId);

    switch (message.type) {
      case "HELLO":
      case "PING":
        return;
      case "NEW_BLOCK":
        this.handleNewBlock(message);
        return;
      case "REQUEST_CHAIN":
        this.handleChainRequest(message);
        return;
      case "CHAIN_RESPONSE":
        this.handleChainResponse(message);
        return;
      default:
        return;
    }
  }

  private handleNewBlock(message: NetworkMessage): void {
    const payload = message.payload as { block?: BlockShape } | undefined;
    const incoming = payload?.block;

    if (!incoming || this.seenBlockHashes.has(incoming.hash)) {
      return;
    }

    const candidate = this.hydrateBlock(incoming);
    if (!candidate) {
      this.emitEvent("warn", "Rejected incoming block (invalid hash).");
      return;
    }

    if (!this.isValidNewBlock(candidate) || !this.isContractConsistent(candidate)) {
      this.emitEvent("warn", `Incoming block mismatch from ${message.nodeId}. Requesting chain.`);
      this.requestChain("mismatch");
      return;
    }

    this.chain = [...this.chain, candidate];
    this.seenBlockHashes.add(candidate.hash);
    this.emitEvent("success", `Received Block #${candidate.index} from ${message.nodeId}.`);
    this.options.onToast?.("New Block Synced from Network!");
    this.notifyChainUpdated("remote-add");
  }

  private handleChainRequest(message: NetworkMessage): void {
    const now = Date.now();
    if (now - this.lastChainResponseAt < CHAIN_RESPONSE_THROTTLE_MS) {
      return;
    }

    this.lastChainResponseAt = now;
    this.sendMessage("CHAIN_RESPONSE", { chain: this.chain });
    this.emitEvent("info", `Shared chain with ${message.nodeId}.`);
  }

  private handleChainResponse(message: NetworkMessage): void {
    const payload = message.payload as { chain?: BlockShape[] } | undefined;
    const incomingChain = payload?.chain;

    if (!incomingChain || incomingChain.length === 0) {
      return;
    }

    const hydrated = this.hydrateChain(incomingChain);
    if (!hydrated) {
      this.emitEvent("warn", "Rejected chain response (invalid hash).");
      return;
    }

    if (!this.isGenesisValid(hydrated[0])) {
      this.emitEvent("warn", "Rejected chain response (genesis mismatch).");
      return;
    }

    const incomingValidation = this.validate(hydrated);
    if (!incomingValidation.isValid) {
      this.emitEvent("warn", "Rejected chain response (invalid chain).");
      return;
    }

    const localValidation = this.validate();
    const shouldReplace = hydrated.length > this.chain.length || !localValidation.isValid;

    if (!shouldReplace) {
      return;
    }

    const previousLength = this.chain.length;
    this.chain = hydrated;
    this.seenBlockHashes = new Set(hydrated.map((block) => block.hash));
    this.emitEvent("success", `Chain replaced (length ${previousLength} -> ${hydrated.length}).`);
    this.options.onToast?.("Chain synced from network.");
    this.notifyChainUpdated("replace-chain");
  }

  private hydrateBlock(shape: BlockShape): Block | null {
    const block = new Block(
      shape.index,
      shape.timestamp,
      shape.data,
      shape.previousHash,
      shape.metadata
    );
    if (block.hash !== shape.hash) {
      return null;
    }
    return block;
  }

  private hydrateChain(chain: BlockShape[]): Block[] | null {
    const hydrated: Block[] = [];
    for (const shape of chain) {
      const block = this.hydrateBlock(shape);
      if (!block) {
        return null;
      }
      hydrated.push(block);
    }
    return hydrated;
  }

  private isGenesisValid(block: Block): boolean {
    const genesis = this.createGenesisBlock();
    return (
      block.index === genesis.index &&
      block.timestamp === genesis.timestamp &&
      stableStringify(block.data) === stableStringify(genesis.data) &&
      stableStringify(block.metadata) === stableStringify(genesis.metadata) &&
      block.previousHash === genesis.previousHash &&
      block.hash === genesis.hash
    );
  }

  private isValidNewBlock(block: Block): boolean {
    const latest = this.getLatestBlock();
    if (block.index !== latest.index + 1) {
      return false;
    }
    if (block.previousHash !== latest.hash) {
      return false;
    }
    return block.hash === block.calculateHash();
  }

  private isContractConsistent(block: Block): boolean {
    return block.metadata.isValid === this.smartContractCheck(block);
  }

  private recordPeer(nodeId: string): void {
    const now = Date.now();
    const isNew = !this.peers.has(nodeId);
    this.peers.set(nodeId, now);

    if (isNew) {
      this.emitEvent("success", `Peer online: ${nodeId}.`);
      this.notifyPeersUpdated();
    }
  }

  private prunePeers(): void {
    const now = Date.now();
    let changed = false;
    for (const [nodeId, lastSeen] of this.peers.entries()) {
      if (now - lastSeen > PEER_TIMEOUT_MS) {
        this.peers.delete(nodeId);
        changed = true;
        this.emitEvent("warn", `Peer offline: ${nodeId}.`);
      }
    }

    if (changed) {
      this.notifyPeersUpdated();
    }
  }

  private notifyPeersUpdated(): void {
    this.options.onPeersUpdated?.(this.peers.size);
  }

  private notifyChainUpdated(source: ChainUpdateSource): void {
    this.options.onChainUpdated?.(this.chain, source);
  }

  private emitEvent(tone: NetworkEventTone, message: string): void {
    this.options.onNetworkEvent?.({ tone, message, ts: Date.now() });
  }

  private sendMessage(type: NetworkMessageType, payload?: unknown): void {
    if (!this.channel) {
      return;
    }

    const message: NetworkMessage = {
      type,
      nodeId: this.nodeId,
      payload,
      ts: Date.now()
    };
    this.channel.postMessage(message);
  }

  private resolveNodeId(): string {
    if (typeof window === "undefined") {
      return `Node-${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
    }

    try {
      const existing = window.sessionStorage.getItem(NODE_ID_STORAGE_KEY);
      if (existing) {
        return existing;
      }

      const generated = `Node-${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
      window.sessionStorage.setItem(NODE_ID_STORAGE_KEY, generated);
      return generated;
    } catch {
      return `Node-${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
    }
  }

  private cloneBlock(block: Block): Block {
    const clone = new Block(
      block.index,
      block.timestamp,
      block.data,
      block.previousHash,
      block.metadata
    );
    clone.hash = block.hash;
    return clone;
  }
}
