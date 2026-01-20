import SHA256 from "crypto-js/sha256";
import { stableStringify } from "./stableStringify";

export type BlockData = string | Record<string, unknown>;

export interface BlockShape {
  index: number;
  timestamp: string;
  data: BlockData;
  previousHash: string;
  hash: string;
}

export interface ValidationResult {
  isValid: boolean;
  brokenIndex: number | null;
}

export class Block implements BlockShape {
  index: number;
  timestamp: string;
  data: BlockData;
  previousHash: string;
  hash: string;

  constructor(index: number, timestamp: string, data: BlockData, previousHash: string) {
    this.index = index;
    this.timestamp = timestamp;
    this.data = data;
    this.previousHash = previousHash;
    this.hash = this.calculateHash();
  }

  calculateHash(): string {
    const payload = `${this.index}|${this.timestamp}|${stableStringify(this.data)}|${this.previousHash}`;
    return SHA256(payload).toString();
  }
}

export class Blockchain {
  chain: Block[];

  constructor(chain?: Block[]) {
    this.chain = chain ? [...chain] : [this.createGenesisBlock()];
  }

  private createGenesisBlock(): Block {
    return new Block(0, new Date(0).toISOString(), "Genesis Block", "0");
  }

  getLatestBlock(): Block {
    return this.chain[this.chain.length - 1];
  }

  addBlock(data: BlockData): Block {
    const latestBlock = this.getLatestBlock();
    const newBlock = new Block(
      this.chain.length,
      new Date().toISOString(),
      data,
      latestBlock.hash
    );
    this.chain = [...this.chain, newBlock];
    return newBlock;
  }

  tamperBlock(index: number, data: BlockData): Block {
    if (index < 0 || index >= this.chain.length) {
      throw new Error("Invalid block index for tampering.");
    }

    const target = this.chain[index];
    const tampered = new Block(target.index, target.timestamp, data, target.previousHash);
    this.chain = this.chain.map((block, blockIndex) =>
      blockIndex === index ? tampered : block
    );
    return tampered;
  }

  validate(): ValidationResult {
    for (let i = 1; i < this.chain.length; i += 1) {
      const current = this.chain[i];
      const previous = this.chain[i - 1];

      if (current.previousHash !== previous.hash) {
        return { isValid: false, brokenIndex: current.index };
      }

      if (current.hash !== current.calculateHash()) {
        return { isValid: false, brokenIndex: current.index };
      }
    }

    return { isValid: true, brokenIndex: null };
  }
}
