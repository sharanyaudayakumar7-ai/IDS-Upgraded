# Hybrid Real-Time Intrusion Detection System (IDS)

**Intelligent Threat Detection · AI-Powered Analysis · Automated IP Response**

<badge color="success">LIVE APPLICATION</badge>

🚀 **Try it here:** [https://idsupgraded.vercel.app/](https://idsupgraded.vercel.app/)

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-black?logo=vercel)](https://idsupgraded.vercel.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-Backend-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Gemini](https://img.shields.io/badge/AI-Google%20Gemini-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)

---

## Overview

Hybrid IDS is a web-based intrusion detection platform designed to monitor network activity, identify suspicious traffic, and provide actionable security insights.

The system combines hybrid threat detection, Firebase real-time services, and Google Gemini-powered analysis to deliver a centralized security monitoring experience.

**Version 2.0** introduces a redesigned interface and an automated IP-blocking workflow for qualifying High and Critical severity threats.

## Key Features

- **Traffic Monitoring** — Monitor network activity, traffic patterns, and security events through an interactive dashboard.
- **Hybrid Threat Detection** — Identify and classify suspicious network activity.
- **Automated IP Blocking** — Automatically initiate blocking workflows for qualifying High and Critical severity threats.
- **Manual IP Management** — Manually block and unblock IP addresses.
- **AI-Powered Analysis** — Generate contextual threat explanations and mitigation recommendations using Google Gemini.
- **Threat History** — Track detected threats and IP-blocking activity.
- **Role-Based Access** — Provide access according to Admin, Analyst, and Viewer roles.
- **Configurable Security Settings** — Manage automatic blocking, allowlisted IP addresses, and firewall configuration.
- **Reports & Analytics** — Review security events and historical information.

## Automated IP Blocking

A major improvement in Version 2.0 is the automated response workflow, designed to reduce manual intervention when serious threats are detected.

### How It Works

1. Network traffic is evaluated by the detection engine.
2. Suspicious activity is classified and assigned a severity level.
3. When automatic blocking is enabled, qualifying High and Critical threats trigger the IP-blocking workflow.
4. Allowlisted IP addresses are excluded from automatic blocking.
5. Blocking attempts and their status are recorded in Firebase Firestore.
6. Authorized users can review blocked IP history and manually unblock addresses.

### Blocking Modes

| Mode | Description |
|---|---|
| Simulation Mode | Records IP-blocking actions within the application without enforcing them on a physical network. |
| Firewall Mode | Sends blocking requests to a configured firewall API and records successful enforcement only after confirmation. |

> **Note:** Actual network-level IP blocking requires a configured and operational firewall integration. Without an external firewall endpoint, the application operates in Simulation Mode.

## Threat Detection

The system supports the identification of the following network attack categories using the NSL-KDD dataset and configured detection logic.

| Attack Category | Description |
|---|---|
| DoS | Denial-of-Service attempts that target system or network availability. |
| Probe | Network scanning and reconnaissance activity. |
| R2L | Attempts to gain unauthorized local access from a remote machine. |
| U2R | Attempts to escalate privileges from a normal user account. |

Detected traffic is classified as **Normal** or **Malicious**, with severity levels used to support security response decisions.

## AI-Powered Threat Intelligence

Google Gemini integration helps transform technical threat information into understandable security insights.

It supports:

- Threat explanations and contextual analysis.
- Identification of suspicious traffic indicators.
- Potential security impact assessment.
- Recommended mitigation actions.

## System Architecture

```text
       NSL-KDD Dataset / Traffic Simulation
                      |
                      v
             Hybrid Detection Engine
                      |
                      v
              Threat Classification
                      |
                      v
                Firebase Firestore
                      |
             +--------+--------+
             |                 |
             v                 v
       React Dashboard    IP Blocking
             |                 |
             v                 v
       Gemini Analysis   Firewall API
             |
             v
       Threat Insights
```

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript |
| Build Tool | Vite |
| Styling | Tailwind CSS |
| Database | Firebase Firestore |
| Authentication | Firebase Authentication |
| Backend Services | Firebase Cloud Functions |
| AI Integration | Google Gemini |
| Data Visualization | Recharts |
| Dataset | NSL-KDD |

## Role-Based Access

The application provides role-based access for different user categories.

| Capability | Admin | Analyst | Viewer |
|---|:---:|:---:|:---:|
| Dashboard Access | ✓ | ✓ | ✓ |
| Traffic Monitoring | ✓ | ✓ | ✓ |
| Threat Analysis | ✓ | ✓ | — |
| IP Blocking Controls | ✓ | ✓ | — |
| Reports | ✓ | ✓ | ✓ |
| Report Export | ✓ | ✓ | — |
| Security Settings | ✓ | — | — |

## Getting Started

### Prerequisites

- Node.js
- npm
- Firebase project

### Installation

```bash
# Clone the repository
git clone https://github.com/sharanyaudayakumar7-ai/IDS-Upgraded.git

# Navigate to the project directory
cd IDS-Upgraded

# Install dependencies
npm install

# Start the development server
npm run dev
```

Open the local development URL displayed in the terminal.

### Firebase Configuration

To run the application with your own Firebase project:

1. Configure your Firebase web application settings in `src/firebase.ts`.
2. Update `.firebaserc` with your Firebase project ID.
3. Enable the required Firebase Authentication providers.
4. Add the application domain under Authentication → Authorized domains.
5. Configure the required Firestore services and Cloud Functions.

### Production Build

```bash
npm run build
```

The production-ready build is generated in the `dist` directory.

## Project Structure

```text
IDS-Upgraded/
├── functions/
│   └── src/
│       └── index.ts
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   ├── contexts/
│   ├── data/
│   │   └── dataset.json
│   ├── lib/
│   │   ├── gemini.ts
│   │   ├── ipBlocker.ts
│   │   └── simulation.ts
│   ├── pages/
│   │   ├── Dashboard.tsx
│   │   ├── Login.tsx
│   │   ├── Reports.tsx
│   │   └── Settings.tsx
│   ├── App.tsx
│   ├── firebase.ts
│   └── types.ts
├── package.json
├── package-lock.json
└── vite.config.ts
```

## Future Enhancements

- Live network packet capture and analysis.
- Production firewall integration.
- Advanced machine learning-based anomaly detection.
- Distributed network traffic processing.
- Enhanced security analytics and alerting.

---

**Hybrid IDS — Detect. Analyze. Respond.**
