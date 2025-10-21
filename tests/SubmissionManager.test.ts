import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV, buffCV, optionalCV, tupleCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_BOUNTY_NOT_FOUND = 101;
const ERR_SUBMISSION_EXISTS = 102;
const ERR_INVALID_STATUS = 103;
const ERR_INVALID_EVIDENCE_HASH = 104;
const ERR_INVALID_BOUNTY_ID = 105;
const ERR_INVALID_SOLVER = 106;
const ERR_INVALID_SUBMISSION_TIME = 107;
const ERR_SUBMISSION_NOT_FOUND = 108;
const ERR_INVALID_UPDATE = 109;
const ERR_DEADLINE_PASSED = 110;
const ERR_INSUFFICIENT_REPUTATION = 111;
const ERR_INVALID_PROOF_TYPE = 112;
const ERR_INVALID_LOCATION_DATA = 113;
const ERR_INVALID_ADDITIONAL_DATA = 114;
const ERR_MAX_SUBMISSIONS_EXCEEDED = 115;
const ERR_AUTHORITY_NOT_SET = 117;

interface Submission {
  bountyId: number;
  solver: string;
  evidenceHash: Buffer;
  submissionTime: number;
  status: string;
  proofType: string;
  locationData: Buffer | null;
  additionalData: string | null;
  reputationAtSubmit: number;
}

interface SubmissionUpdate {
  updateTime: number;
  updater: string;
  newStatus: string;
  reason: string | null;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class SubmissionManagerMock {
  state: {
    submissionCounter: number;
    maxSubmissionsPerBounty: number;
    submissionFee: number;
    authorityContract: string | null;
    minReputationRequired: number;
    submissions: Map<number, Submission>;
    submissionsByBounty: Map<number, number[]>;
    submissionUpdates: Map<number, SubmissionUpdate>;
  } = this.resetState();
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  stxTransfers: Array<{ amount: number; from: string; to: string }> = [];
  mockBountyDetails: Map<number, { deadline: number }> = new Map();
  mockUserDetails: Map<string, { role: string; reputation: number }> = new Map();
  mockVerifier: string = "ST2VERIFIER";

  private resetState() {
    return {
      submissionCounter: 0,
      maxSubmissionsPerBounty: 50,
      submissionFee: 100,
      authorityContract: null,
      minReputationRequired: 10,
      submissions: new Map(),
      submissionsByBounty: new Map(),
      submissionUpdates: new Map(),
    };
  }

  reset() {
    this.state = this.resetState();
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.stxTransfers = [];
    this.mockBountyDetails = new Map();
    this.mockUserDetails = new Map();
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: ERR_INVALID_SOLVER };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setMaxSubmissionsPerBounty(newMax: number): Result<boolean> {
    if (newMax <= 0) return { ok: false, value: ERR_INVALID_UPDATE };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.maxSubmissionsPerBounty = newMax;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (newFee < 0) return { ok: false, value: ERR_INVALID_UPDATE };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  setMinReputationRequired(newMin: number): Result<boolean> {
    if (newMin <= 0) return { ok: false, value: ERR_INVALID_UPDATE };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.minReputationRequired = newMin;
    return { ok: true, value: true };
  }

  submitSolution(
    bountyId: number,
    evidenceHash: Buffer,
    proofType: string,
    locationData: Buffer | null,
    additionalData: string | null
  ): Result<number> {
    if (!this.mockBountyDetails.has(bountyId)) return { ok: false, value: ERR_BOUNTY_NOT_FOUND };
    const user = this.mockUserDetails.get(this.caller);
    if (!user || user.role !== "solver") return { ok: false, value: ERR_NOT_AUTHORIZED };
    const currentSubs = this.state.submissionsByBounty.get(bountyId) || [];
    if (currentSubs.length >= this.state.maxSubmissionsPerBounty) return { ok: false, value: ERR_MAX_SUBMISSIONS_EXCEEDED };
    if (bountyId <= 0) return { ok: false, value: ERR_INVALID_BOUNTY_ID };
    if (evidenceHash.length !== 32) return { ok: false, value: ERR_INVALID_EVIDENCE_HASH };
    if (this.caller === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_SOLVER };
    if (!["photo", "report", "gps"].includes(proofType)) return { ok: false, value: ERR_INVALID_PROOF_TYPE };
    if (locationData && locationData.length > 64) return { ok: false, value: ERR_INVALID_LOCATION_DATA };
    if (additionalData && additionalData.length > 256) return { ok: false, value: ERR_INVALID_ADDITIONAL_DATA };
    if (user.reputation < this.state.minReputationRequired) return { ok: false, value: ERR_INSUFFICIENT_REPUTATION };
    if (this.blockHeight > this.mockBountyDetails.get(bountyId)!.deadline) return { ok: false, value: ERR_DEADLINE_PASSED };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };

    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.submissionCounter;
    const submission: Submission = {
      bountyId,
      solver: this.caller,
      evidenceHash,
      submissionTime: this.blockHeight,
      status: "pending",
      proofType,
      locationData,
      additionalData,
      reputationAtSubmit: user.reputation,
    };
    this.state.submissions.set(id, submission);
    this.state.submissionsByBounty.set(bountyId, [...currentSubs, id]);
    this.state.submissionCounter++;
    return { ok: true, value: id };
  }

  updateSubmissionStatus(id: number, newStatus: string, reason: string | null): Result<boolean> {
    const sub = this.state.submissions.get(id);
    if (!sub) return { ok: false, value: ERR_SUBMISSION_NOT_FOUND };
    if (this.caller !== this.mockVerifier) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (!["pending", "approved", "rejected"].includes(newStatus)) return { ok: false, value: ERR_INVALID_STATUS };
    if (sub.status === newStatus) return { ok: false, value: ERR_INVALID_UPDATE };
    if (sub.status === "approved" || sub.status === "rejected") return { ok: false, value: ERR_INVALID_UPDATE };

    const updated: Submission = { ...sub, status: newStatus };
    this.state.submissions.set(id, updated);
    this.state.submissionUpdates.set(id, {
      updateTime: this.blockHeight,
      updater: this.caller,
      newStatus,
      reason,
    });
    return { ok: true, value: true };
  }

  getSubmissionCount(): Result<number> {
    return { ok: true, value: this.state.submissionCounter };
  }

  checkSubmissionExistence(id: number): Result<boolean> {
    return { ok: true, value: this.state.submissions.has(id) };
  }
}

describe("SubmissionManager", () => {
  let contract: SubmissionManagerMock;

  beforeEach(() => {
    contract = new SubmissionManagerMock();
    contract.reset();
  });

  it("submits a solution successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 100 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 15 });
    const evidence = Buffer.alloc(32);
    const result = contract.submitSolution(1, evidence, "photo", null, null);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    expect(contract.stxTransfers).toEqual([{ amount: 100, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects invalid evidence hash", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 100 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 15 });
    const evidence = Buffer.alloc(31);
    const result = contract.submitSolution(1, evidence, "photo", null, null);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_EVIDENCE_HASH);
  });

  it("updates submission status successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 100 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 15 });
    const evidence = Buffer.alloc(32);
    contract.submitSolution(1, evidence, "photo", null, null);
    contract.caller = "ST2VERIFIER";
    const result = contract.updateSubmissionStatus(0, "approved", "Good work");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });

  it("rejects update by non-verifier", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 100 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 15 });
    const evidence = Buffer.alloc(32);
    contract.submitSolution(1, evidence, "photo", null, null);
    const result = contract.updateSubmissionStatus(0, "approved", "Good work");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects submission past deadline", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 50 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 15 });
    contract.blockHeight = 60;
    const evidence = Buffer.alloc(32);
    const result = contract.submitSolution(1, evidence, "photo", null, null);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_DEADLINE_PASSED);
  });

  it("rejects insufficient reputation", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 100 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 5 });
    const evidence = Buffer.alloc(32);
    const result = contract.submitSolution(1, evidence, "photo", null, null);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_REPUTATION);
  });

  it("sets min reputation successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setMinReputationRequired(20);
    expect(result.ok).toBe(true);
    expect(contract.state.minReputationRequired).toBe(20);
  });

  it("gets submission count correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 100 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 15 });
    const evidence = Buffer.alloc(32);
    contract.submitSolution(1, evidence, "photo", null, null);
    const result = contract.getSubmissionCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
  });

  it("checks submission existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.mockBountyDetails.set(1, { deadline: 100 });
    contract.mockUserDetails.set("ST1TEST", { role: "solver", reputation: 15 });
    const evidence = Buffer.alloc(32);
    contract.submitSolution(1, evidence, "photo", null, null);
    const result = contract.checkSubmissionExistence(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });
});