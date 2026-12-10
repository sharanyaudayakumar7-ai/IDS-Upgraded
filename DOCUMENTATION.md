# A Scalable Intrusion Detection System Using Hybrid Machine Learning Models and Apache Kafka

## 1. Project Abstract
Traditional Intrusion Detection Systems (IDS) often struggle with scalability and real-time processing of high-volume network traffic, leading to delayed threat mitigation. This project presents a scalable, cloud-native IDS designed to process streaming network data, classify traffic as normal or anomalous, and provide actionable security intelligence. While simulating high-speed ingestion (architecturally designed for Apache Kafka), the current prototype leverages Firebase real-time listeners for data streaming. It integrates a simulated hybrid machine learning approach to detect complex cyber attacks (DoS, Probe, R2L, U2R). Furthermore, the integration of Vertex AI (Gemini) enables intelligent threat explainability, translating raw network signatures into human-readable analysis and actionable mitigation steps. The system incorporates Role-Based Access Control (RBAC), ensuring secure and reliable operation tailored to different organizational roles.

## 2. Problem Statement
Modern corporate networks generate massive amounts of high-velocity traffic. Traditional, rule-based IDS solutions suffer from:
1. High false-positive rates when dealing with zero-day or mutating threats.
2. Inability to scale dynamically during sudden traffic spikes.
3. Lack of clear, contextual explanations for detected threats, forcing security analysts to spend hours investigating raw packet data manually.

## 3. Proposed Solution
A cloud-based, real-time IDS that:
- Captures and visualizes network traffic continuously.
- Classifies traffic into "Normal" or specialized attack vectors.
- Immediately alerts on high-severity threats.
- Uses Generative AI (Gemini via Firebase Functions) to interpret malicious payloads, explain the attack methodology, and recommend instant mitigation steps.

## 4. System Architecture
```text
  +-------------------+       +-----------------------+      +------------------+
  |                   | ----> |                       | ---> |                  |
  |  Network Streams  |       |  Simulated Ingestion  |      | Firestore Db     |
  |  (Simulated Data) |       |  (Kafka Blueprint)    |      | (Traffic/Alerts) |
  |                   | <---- |                       | <--- |                  |
  +-------------------+       +-----------------------+      +------------------+
                                                                     |
                                                                     v
  +-------------------+       +-----------------------+      +------------------+
  |  Security Analyst | <---- |   React Dashboard     | <--- |  Real-Time UI    |
  |  (Client Browser) | ----> |   (Visualizations)    | ---- |  Listener Hooks  |
  +-------------------+       +-----------------------+      +------------------+
                                      |
                                      v
                              +-----------------------+
                              | Firebase Functions    |
                              | Vertex AI (Gemini)    |
                              +-----------------------+
```

## 5. Tech Stack
- **Frontend:** React 18, TypeScript, Tailwind CSS, Recharts (Modern UI, type safety, fast rendering).
- **Backend & Database:** Firebase Auth, Firestore (Real-time NoSQL capability perfectly fits streaming data).
- **AI Integration:** Google Vertex AI Gemini via Firebase Cloud Functions.
- **Hosting:** Firebase Hosting.

## 6. Database Design
Collections in Firestore:
- `users`: `{ uid, email, displayName, photoURL, role, createdAt }`
- `traffic_logs`: `{ timestamp, source_ip, protocol, packet_size, traffic_type (attack/normal), attack_type, confidence, severity }`
- `system_config`: `{ attack_sensitivity, dos_threshold, probe_threshold, r2l_threshold, u2r_threshold, streaming_speed }`
- `alerts`: `{ timestamp, trafficId, attackType, severity, sourceIp, resolved, actionTaken }`

## 7. Module Description
- **Authentication Module:** Manages Google OAuth and email/password logins with RBAC (Admin, Analyst, Viewer).
- **Dashboard Module:** Real-time data visualization using Recharts. Provides immediate overview of traffic volume, attack counts, and severity.
- **IDS Simulation Engine:** Generates mock network traffic and injects simulated threats to validate UI responsiveness and system thresholds.
- **Alert & Response Module:** Displays active threats. Analysts can acknowledge alerts and select simulated remediation actions (e.g., Blocking an IP).
- **Reporting Module:** Historical log viewing and CSV exporting.

## 8. AI Feature Explanation
When an anomaly is detected, an analyst can trigger the "Analyze Threat" feature. The frontend sends the raw traffic data parameters to a Firebase Cloud Function. This function construct a prompt including the signature metadata and queries the GenAI Gemini Model. Gemini returns a formatted, human-readable report detailing:
- The likelihood and nature of the attack vector.
- Why the specific bytes/protocol combination represents a threat.
- Prescriptive steps to secure the network.

## 9. Security Implementation
- **Authentication:** Managed securely via Firebase Auth.
- **RBAC:** Roles defined in Firestore user documents prevent Viewers from executing IP blocks or modifying records.
- **Environment config:** Cloud functions hide API keys. Database rules restrict write operations to authenticated/authorized identities (in production config).

## 10. Deployment Architecture
Stored entirely on GCP/Firebase infrastructure. The web app is built into static assets and served globally via Firebase Hosting CDN. Backend logic relies on serverless execution (Cloud Functions), ensuring zero idle cost and infinite scaling. Database relies on Firestore's real-time document listeners.

## 11. Future Enhancements
1. **Real Kafka Integration:** Exchange the simulation layer for a true Apache Kafka cluster ingesting live PCAP data.
2. **True ML Pipeline:** Train a TensorFlow/PyTorch model on datasets like NSL-KDD and deploy it to a Vertex AI endpoint.
3. **Automated Remediation:** Allow the system to automatically interface with firewall APIs (e.g., pfSense) to block IPs without human intervention for high-confidence threats.
4. **Advanced Threat Hunting:** Search heuristics based on more extended periods to detect slow-acting APTs (Advanced Persistent Threats).
5. **Multi-Tenant Support:** Allow multiple distinct organizations to use the dashboard with partitioned data.

## 12. Viva Q&A
1. **Q:** What is the main objective of this project? **A:** To build a scalable, real-time intrusion detection dashboard that monitors network traffic and uses AI to explain threats.
2. **Q:** Why use React for the frontend? **A:** It allows for building highly responsive, component-based UIs that efficiently update when real-time data streams in.
3. **Q:** How is the data streaming handled? **A:** It is simulated via Firebase Firestore's real-time snapshot listeners, modeling how a Kafka stream would perform.
4. **Q:** What is hybrid about the machine learning model? **A:** In a complete implementation, it implies using a mix of signature-based detection and anomaly-based detection.
5. **Q:** What does the AI feature do? **A:** It takes raw attack data and generates a human-readable explanation and mitigation strategy using the Gemini API.
6. **Q:** What are the different user roles? **A:** Admin, Security Analyst, and Viewer.
7. **Q:** How does Role-Based Access Control work here? **A:** The Firestore user document stores the role. The UI reads this and hides/disables actions (like blocking IPs) for unauthorized roles.
8. **Q:** What attacks does the system detect? **A:** It simulates DoS, Probe, R2L (Root to Local), and U2R (User to Root).
9. **Q:** Why Firebase? **A:** It provides an integrated suite (Auth, Realtime DB, Hosting, serverless functions) perfect for rapid deployment and real-time syncing.
10. **Q:** What are false positives in IDS? **A:** When the system flags normal, benign traffic as malicious.
11. **Q:** How does a DoS attack work? **A:** It floods a network or server with traffic to overwhelm it and make it unavailable to legitimate users.
12. **Q:** What is a Probe attack? **A:** Scanning a network to gather information or find vulnerabilities (e.g., port scanning).
13. **Q:** What does the confidence score mean? **A:** The statistical probability calculated by the model that a specific network event is indeed a threat.
14. **Q:** How is Gemini connected? **A:** Through a Firebase Cloud Function, which acts as a secure backend keeping API keys safe.
15. **Q:** What's the benefit of the dashboard visualization? **A:** Analysts can instantly see traffic spikes or the volume of attacks without manually reading log files.
16. **Q:** Is the system actually evaluating packets right now? **A:** No, the packet inspection and Kafka streams are simulated conceptually for this prototype.
17. **Q:** What happens when an IP is blocked in the app? **A:** The system updates the alert document's state to resolved, simulating an API call to a firewall.
18. **Q:** How do you ensure the system is secure from unauthorized access? **A:** Using Firebase Authentication and Firestore security rules.
19. **Q:** What happens if the Gemini AI fails or timeouts? **A:** System catches the error and provides a fallback, resilient template-based explanation.
20. **Q:** How does TypeScript help in this project? **A:** It provides static typing, reducing runtime errors and improving code maintainability.
21. **Q:** Explain the use of Recharts. **A:** A React wrapper for D3.js used to render the dynamic traffic line charts and provide visual insights.
22. **Q:** What is Tailwind CSS? **A:** A utility-first CSS framework used for rapidly building custom, responsive UI designs.
23. **Q:** How is historical data retrieved? **A:** Through standard Firestore single-source queries natively reading the `traffic_logs` document collection cleanly ordering by streaming timestamps.
24. **Q:** Why export logs to CSV? **A:** So security teams can perform off-platform analysis or audit compliance in tools like Excel.
25. **Q:** How would you scale this for enterprise use? **A:** Implement a real Kafka ingest queue, deploy containerized ML microservices on Kubernetes, and use a dedicated timeseries database.
