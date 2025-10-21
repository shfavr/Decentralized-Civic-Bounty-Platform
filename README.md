# Decentralized Civic Bounty Platform

This project leverages the Stacks blockchain and Clarity smart contracts to create a decentralized platform for civic bounties, addressing real-world civic challenges like infrastructure maintenance, environmental cleanup, or community-driven initiatives. Governments, organizations, or individuals can post bounties for tasks (e.g., fixing potholes, cleaning public spaces, or reporting civic issues), and community members can complete these tasks to earn cryptocurrency rewards. The platform ensures transparency, trustless verification, and fair reward distribution.

## ✨ Features

- 🏛 **Bounty Creation**: Authorized entities (e.g., municipalities, NGOs) create bounties with clear tasks, rewards, and verification criteria.
- ✅ **Task Submission**: Community members submit proof of task completion (e.g., photos, GPS data, or reports).
- 🔍 **Decentralized Verification**: Verifiers (community or designated validators) vote to approve or reject submissions.
- 💰 **Reward Distribution**: Approved submissions trigger automatic reward payouts in STX (Stacks' native token).
- 🛡 **Reputation System**: Tracks user reliability for both bounty creators and solvers to ensure trust.
- 📊 **Transparency Dashboard**: Publicly viewable records of all bounties, submissions, and outcomes.
- 🚫 **Fraud Prevention**: Prevents duplicate submissions and ensures funds are locked until tasks are verified.

## 🛠 How It Works

**For Bounty Creators**
- Register as an authorized entity (e.g., a city council or NGO).
- Create a bounty by specifying:
  - Task description (e.g., "Fix pothole at Main St.").
  - Reward amount in STX.
  - Verification criteria (e.g., photo evidence or GPS coordinates).
  - Deadline and verifier pool (community or designated).
- Funds are locked in a smart contract until the bounty is completed.

**For Bounty Solvers**
- Browse open bounties and select tasks.
- Complete the task and submit proof (e.g., upload a photo or report via the platform).
- Await verification from the designated verifier pool.

**For Verifiers**
- Review submissions and vote to approve or reject based on evidence.
- Earn a small reward for participating in verification.

**Reward Flow**
- Upon approval, the smart contract releases the locked funds to the solver.
- If rejected, funds are refunded to the creator or rolled over to a new bounty.

