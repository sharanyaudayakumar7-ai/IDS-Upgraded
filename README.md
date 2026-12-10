# Hybrid Real-Time Intrusion Detection System (IDS)

\<p align="center">   \*\*Intelligent Threat Detection · AI-Powered Analysis · Automated IP Response\*\* \</p>

\<p align="center">   \<a href="[https://idsupgraded.vercel.app/](https://idsupgraded.vercel.app/)">Live Demo\</a> ·   \<a href="[https://github.com/sharanyaudayakumar7-ai/IDS-Upgraded](https://github.com/sharanyaudayakumar7-ai/IDS-Upgraded)">GitHub Repository\</a> \</p>

\<p align="center">   ![React]\([https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black](https://img.shields.io/badge/React-19-61DAFB?logo=react\&logoColor=black))   ![TypeScript]\([https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript\&logoColor=white))   ![Vite]\([https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white](https://img.shields.io/badge/Vite-8-646CFF?logo=vite\&logoColor=white))   ![Firebase]\([https://img.shields.io/badge/Firebase-Backend-FFCA28?logo=firebase&logoColor=black](https://img.shields.io/badge/Firebase-Backend-FFCA28?logo=firebase\&logoColor=black))   ![Gemini]\([https://img.shields.io/badge/AI-Gemini-4285F4?logo=google](https://img.shields.io/badge/AI-Gemini-4285F4?logo=google)) \</p>

## Overview

Hybrid IDS is a real-time intrusion detection platform designed to monitor network traffic, identify suspicious activity, and provide actionable security insights.

It combines rule-based and heuristic threat classification, Firebase real-time data services, and Google Gemini-powered analysis to help identify and respond to potential network threats through a centralized dashboard.

**Version 2.0** introduces an upgraded interface and automated IP-blocking workflow for High and Critical severity threats.

## Key Features

- **Real-Time Traffic Monitoring** – Visualize network activity, traffic patterns, and security events through a live dashboard.
- **Hybrid Threat Detection** – Classify suspicious traffic using configurable detection rules and heuristics.
- **Automated IP Blocking** – Automatically initiate IP-blocking actions for qualifying High and Critical severity threats.
- **Manual IP Controls** – Retain the ability to manually block and unblock IP addresses.
- **AI-Powered Threat Analysis** – Use Google Gemini to generate contextual explanations and mitigation recommendations.
- **Threat History** – Track detected threats, blocked IP addresses, and remediation activity.
- **Role-Based Access Control** – Separate permissions for Admin, Analyst, and Viewer roles.
- **Configurable Detection Settings** – Adjust detection thresholds, automatic blocking, and IP allowlists.
- **Reports & Analytics** – Review historical traffic records and export reports.

## Automated IP Blocking

Version 2.0 introduces an automated response workflow that reduces the need for manual intervention when serious threats are detected.

**How it works:**

1. The detection engine evaluates incoming traffic.
2. Suspicious activity is classified and assigned a severity level.
3. When automatic blocking is enabled, qualifying High and Critical threats trigger the IP-blocking workflow.
4. Allowlisted IP addresses are excluded from automatic blocking.
5. Blocking attempts and their status are recorded in Firestore.
6. Administrators can review blocked IP history and manually unblock addresses.

**Enforcement modes**

- **Simulation Mode:** Records blocking actions in the application when no external firewall endpoint is configured.
- **Firewall Mode:** Sends blocking requests to a configured firewall API and reports successful enforcement only after receiving confirmation.

> Actual network-level blocking requires a configured and operational firewall integration. Without one, the application records simulated blocking actions.

## Threat Detection

The system identifies four major categories of network attacks based on the NSL-KDD dataset and configured detection logic.

| Attack | Description                                                                          |
| ------ | ------------------------------------------------------------------------------------ |
| DoS    | Attempts to exhaust network or system resources.                                     |
| Probe  | Scanning activity used to discover hosts, ports, or network services.                |
| R2L    | Attempts to gain unauthorized local access from a remote machine.                    |
| U2R    | Attempts to escalate privileges from a regular user to root or administrator access. |

Traffic is classified as Normal or Malicious and assigned an appropriate severity level.

## AI-Powered Threat Intelligence

Google Gemini integration provides contextual analysis of detected threats.

It helps translate technical traffic information into understandable security insights, including:

- Threat identification and explanation.
- Suspicious traffic indicators.
- Potential security impact.
- Recommended mitigation actions.

## System Architecture

```text
       NSL-KDD Dataset / Traffic Simulation
                      |
                      v
            Hybrid Detection Engine
                      |
             Threat Classification
                      |
                      v
                Google Firestore
                      |
          +-----------+-----------+
          |                       |
          v                       v
    React Dashboard        Automated IP Blocking
          |                       |
          v                       v
    Gemini Analysis       Firewall API (Optional)
          |
          v
    Threat Insights
```

Firestore provides real-time data synchronization between the application components.

## Technology Stack

| Category           | Technologies             |
| ------------------ | ------------------------ |
| Frontend           | React, TypeScript        |
| Build Tool         | Vite                     |
| Styling            | Tailwind CSS             |
| Database           | Firebase Firestore       |
| Authentication     | Firebase Authentication  |
| Backend            | Firebase Cloud Functions |
| AI Integration     | Google Gemini            |
| Data Visualization | Recharts                 |
| Dataset            | NSL-KDD                  |

## Role-Based Access

| Capability          | Admin | Analyst | Viewer |
| ------------------- | :---: | :-----: | :----: |
| View Dashboard      |   ✓   |    ✓    |    ✓   |
| Monitor Traffic     |   ✓   |    ✓    |    ✓   |
| AI Threat Analysis  |   ✓   |    ✓    |    —   |
| Block / Unblock IPs |   ✓   |    ✓    |    —   |
| View Reports        |   ✓   |    ✓    |    ✓   |
| Export Reports      |   ✓   |    ✓    |    —   |
| Manage Settings     |   ✓   |    —    |    —   |

## Getting Started

### Prerequisites

- Node.js
- npm
- A Firebase project

### Installation

```bash
# Clone the repository
git clone https://github.com/sharanyaudayakumar7-ai/IDS-Upgraded.git

# Navigate to the project
cd IDS-Upgraded

# Install dependencies
npm install

# Start the development server
npm run dev
```

Open the local URL displayed in your terminal.

### Firebase Configuration

To connect your own Firebase project:

1. Configure your Firebase web application settings in `src/firebase.ts`.
2. Update `.firebaserc` with your Firebase project ID.
3. Enable the required Firebase Authentication providers.
4. Add your application's domains under Firebase Authentication → Authorized domains.
5. Configure Firestore and the required Cloud Functions.

### Production Build

```bash
npm run build
```

The optimized production build is generated in the `dist` directory.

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
└── vite.config.ts
```

## Future Enhancements

- Live network packet capture and analysis.
- Integration with production firewall infrastructure.
- Advanced machine learning-based anomaly detection.
- Scalable distributed traffic processing.
- Enhanced security analytics and alerting.

## License

This project is licensed under the MIT License, subject to the repository's license file.

---

\<p align="center">
&#x20; \*\*Hybrid IDS — Detect. Analyze. Respond.\*\*
\</p>
