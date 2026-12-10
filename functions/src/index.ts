import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { GoogleGenAI } from '@google/genai';
import axios from 'axios';
import Papa from 'papaparse';

admin.initializeApp();

// Initialize Vertex AI with GenAI SDK
// It is assumed the Firebase environment has default credentials or GOOGLE_API_KEY set
const ai = new GoogleGenAI({});

export const analyzeThreat = functions.https.onCall(async (data, context) => {
  // Use context.auth to verify user is logged in
  if (!context.auth) {
    throw new functions.https.HttpsError(
      'unauthenticated',
      'You must be logged in to analyze threats.'
    );
  }

  const { trafficData } = data;

  if (!trafficData) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'Traffic data is required.'
    );
  }

  const prompt = `
    You are an expert cybersecurity analyst. Analyze the following network traffic record and explain if it is malicious, why, and suggest mitigation steps. Format the response cleanly in Markdown.
    
    Data:
    Timestamp: ${new Date(trafficData.timestamp).toISOString()}
    Source IP: ${trafficData.sourceIp}
    Destination IP: ${trafficData.destIp}
    Protocol: ${trafficData.protocol}
    Bytes: ${trafficData.bytes}
    Classification: ${trafficData.type}
    Attack Type: ${trafficData.attackType || 'None'}
    Confidence: ${trafficData.confidenceScore || 0}%
    Severity: ${trafficData.severity || 'Normal'}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    
    return {
      explanation: response.text,
    };
  } catch (error) {
    console.error('Error calling Gemini API:', error);
    throw new functions.https.HttpsError('internal', 'AI analysis failed');
  }
});

// NSL-KDD Constants and Column Mappings
const NSL_URL = 'https://raw.githubusercontent.com/defcom17/NSL_KDD/master/KDDTrain%2B_20Percent.txt';
// Selected features index based on standard NSL-KDD distribution
// 1: protocol_type, 4: src_bytes, 5: dst_bytes, 41: class (attack/normal)
const MAPPED_ATTACKS: Record<string, string> = {
  'neptune': 'DoS', 'smurf': 'DoS', 'pod': 'DoS', 'teardrop': 'DoS', 'land': 'DoS', 'back': 'DoS',
  'ipsweep': 'Probe', 'satan': 'Probe', 'portsweep': 'Probe', 'nmap': 'Probe',
  'guess_passwd': 'R2L', 'ftp_write': 'R2L', 'imap': 'R2L', 'phf': 'R2L', 'multihop': 'R2L',
  'buffer_overflow': 'U2R', 'rootkit': 'U2R', 'loadmodule': 'U2R', 'perl': 'U2R'
};

export const preprocessNslKdd = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Unauthorized.');
  
  try {
    const response = await axios.get(NSL_URL);
    const parsed = Papa.parse<string[]>(response.data, { skipEmptyLines: true });
    
    // Process top 500 records to Firestore to avoid function timeout and quota
    const records = parsed.data.slice(0, 500);
    const batch = admin.firestore().batch();
    const db = admin.firestore();
    
    let processedCount = 0;
    records.forEach((row, i) => {
      if (row.length < 42) return;
      
      const protocol = (row[1] || 'TCP').toUpperCase();
      const srcBytes = parseInt(row[4]) || 0;
      const attackLabel = row[41];
      
      const type = attackLabel === 'normal' ? 'Normal' : 'Malicious';
      const attackType = type === 'Malicious' ? (MAPPED_ATTACKS[attackLabel] || 'Probe') : null;
      const severity = type === 'Malicious' ? (['DoS', 'U2R'].includes(attackType!) ? 'High' : 'Medium') : null;
      const confidenceScore = type === 'Malicious' ? Math.floor(Math.random() * 20) + 80 : Math.floor(Math.random() * 30);
      
      const docRef = db.collection('processed_dataset').doc(`kdd_rec_${i}`);
      batch.set(docRef, {
        source_ip: `192.168.1.${Math.floor(Math.random() * 255)}`, // NSL-KDD doesn't cleanly expose raw IPs, mock it
        dest_ip: '10.0.0.5',
        protocol,
        packet_size: srcBytes,
        traffic_type: type,
        attack_type: attackType,
        confidence_score: confidenceScore,
        severity,
        processed_at: admin.firestore.FieldValue.serverTimestamp()
      });
      processedCount++;
    });
    
    await batch.commit();
    return { success: true, count: processedCount, message: 'Dataset processed and cached.' };
  } catch (error) {
    console.error('Preprocessing Error:', error);
    throw new functions.https.HttpsError('internal', 'Data fetch/processing failed.');
  }
});

export const streamNslKdd = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Unauthorized.');

  const db = admin.firestore();
  
  // Read a sequential batch of records from the processed cache
  const snapshot = await db.collection('processed_dataset').limit(60).get();
  
  if (snapshot.empty) {
    throw new functions.https.HttpsError('not-found', 'Run preprocess first.');
  }

  // Simulate Kafka Stream by pushing batches over time
  // Cloud function is limited by timeout. We push batches of 2 every 3 seconds for ~30 seconds total.
  const docs = snapshot.docs.map(d => d.data());
  const streamDuration = 30; // 30 seconds
  const interval = 3000; // 3 seconds
  const iterations = streamDuration / (interval / 1000);
  
  let currentIndex = 0;
  for (let i = 0; i < iterations; i++) {
    const batchData = docs.slice(currentIndex, currentIndex + 2); // 2 records per batch
    if (batchData.length === 0) break;
    
    const streamBatch = db.batch();
    for (const record of batchData) {
      const trafficRef = db.collection('traffic').doc();
      const trafficData = {
        timestamp: Date.now(),
        sourceIp: record.source_ip,
        destIp: record.dest_ip,
        protocol: record.protocol,
        bytes: record.packet_size,
        type: record.traffic_type,
        attackType: record.attack_type || null,
        severity: record.severity || null,
        confidenceScore: record.confidence_score,
        isFlagged: record.severity === 'High'
      };
      
      streamBatch.set(trafficRef, trafficData);
      
      if (trafficData.isFlagged) {
         const alertRef = db.collection('alerts').doc();
         streamBatch.set(alertRef, {
           trafficId: trafficRef.id,
           timestamp: trafficData.timestamp,
           attackType: trafficData.attackType,
           severity: trafficData.severity,
           sourceIp: trafficData.sourceIp,
           resolved: false
         });
      }
    }
    
    await streamBatch.commit();
    currentIndex += 2;
    await new Promise(resolve => setTimeout(resolve, interval)); // Wait 3 seconds
  }
  
  return { success: true, message: 'Streaming simulation complete.' };
});
