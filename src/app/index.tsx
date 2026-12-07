// 1. Polyfill wajib untuk MQTT di React Native (Harus di paling atas)
import { Buffer } from 'buffer';
import process from 'process';
global.Buffer = Buffer;
global.process = process;

import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Switch,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import mqtt, { MqttClient } from 'mqtt';
import {
  Wind,
  Thermometer,
  Droplets,
  AlertTriangle,
  Wifi,
  WifiOff,
  Fan,
  Activity,
} from 'lucide-react-native';

// Struktur data JSON yang dikirim dari ESP32
interface SensorData {
  device: string;
  co_raw: number;
  co_volt: number;
  temperature: number;
  humidity: number;
  // Siap untuk sensor tambahan nanti:
  tvoc_raw?: number;
  lpg_raw?: number;
  pm25?: number;
}

export default function AirQualityDashboard() {
  const [client, setClient] = useState<MqttClient | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  
  // State data sensor
  const [sensorData, setSensorData] = useState<SensorData>({
    device: 'esp32_workshop_01',
    co_raw: 0,
    co_volt: 0,
    temperature: 0,
    humidity: 0,
  });

  // State kontrol Exhaust Fan
  const [isAutoMode, setIsAutoMode] = useState<boolean>(true);
  const [manualFanState, setManualFanState] = useState<boolean>(false);

  // Topik MQTT (Harus sama dengan kode di ESP32)
  const TOPIC_SENSOR = 'workshop/fab/air_quality';
  const TOPIC_CONTROL = 'workshop/fab/exhaust_control';

  useEffect(() => {
    // Hubungkan ke HiveMQ via Secure WebSocket (WSS) port 8884
    const brokerUrl = 'wss://broker.hivemq.com:8884/mqtt';
    const mqttClient = mqtt.connect(brokerUrl, {
      clientId: 'MobileApp_' + Math.random().toString(16).substring(2, 8),
      clean: true,
      reconnectPeriod: 3000,
    });

    mqttClient.on('connect', () => {
      setIsConnected(true);
      mqttClient.subscribe(TOPIC_SENSOR, (err) => {
        if (!err) {
          console.log('Berhasil subscribe ke topik sensor');
        }
      });
    });

    mqttClient.on('message', (topic, message) => {
      if (topic === TOPIC_SENSOR) {
        try {
          const parsed: SensorData = JSON.parse(message.toString());
          setSensorData((prev) => ({ ...prev, ...parsed }));
        } catch (error) {
          console.error('Gagal parsing JSON:', error);
        }
      }
    });

    mqttClient.on('close', () => {
      setIsConnected(false);
    });

    mqttClient.on('error', (err) => {
      console.error('MQTT Error:', err);
      setIsConnected(false);
    });

    setClient(mqttClient);

    return () => {
      mqttClient.end();
    };
  }, []);

  // Fungsi mengirim perintah kontrol kipas ke ESP32
  const sendControlCommand = (auto: boolean, fanOn: boolean) => {
    if (client && isConnected) {
      const payload = JSON.stringify({
        mode: auto ? 'AUTO' : 'MANUAL',
        fan: fanOn ? 'ON' : 'OFF',
      });
      client.publish(TOPIC_CONTROL, payload);
    }
  };

  const handleModeToggle = (value: boolean) => {
    setIsAutoMode(value);
    sendControlCommand(value, manualFanState);
  };

  const handleFanToggle = (value: boolean) => {
    setManualFanState(value);
    sendControlCommand(isAutoMode, value);
  };

  // Status bahaya berdasarkan ambang batas CO Raw (sesuaikan dengan kalibrasi Anda)
  const isDanger = sensorData.co_raw > 1500;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Header & Status Koneksi */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Workshop Air Monitor</Text>
            <Text style={styles.subtitle}>Sistem Monitoring & Kontrol IoT</Text>
          </View>
          <View
            style={[
              styles.badge,
              { backgroundColor: isConnected ? '#064E3B' : '#7F1D1D' },
            ]}
          >
            {isConnected ? (
              <Wifi size={16} color="#34D399" />
            ) : (
              <WifiOff size={16} color="#F87171" />
            )}
            <Text
              style={[
                styles.badgeText,
                { color: isConnected ? '#34D399' : '#F87171' },
              ]}
            >
              {isConnected ? 'LIVE' : 'OFFLINE'}
            </Text>
          </View>
        </View>

        {/* Banner Status Udara */}
        <View
          style={[
            styles.statusBanner,
            {
              backgroundColor: isDanger ? '#7F1D1D' : '#065F46',
              borderColor: isDanger ? '#EF4444' : '#10B981',
            },
          ]}
        >
          <AlertTriangle size={28} color="#FFFFFF" />
          <View style={styles.statusTextContainer}>
            <Text style={styles.statusTitle}>
              {isDanger ? 'PERINGATAN: KUALITAS UDARA BURUK' : 'KUALITAS UDARA AMAN'}
            </Text>
            <Text style={styles.statusDesc}>
              {isDanger
                ? 'Kadar gas CO melebihi batas! Exhaust fan aktif.'
                : 'Parameter gas & suhu berada dalam batas normal.'}
            </Text>
          </View>
        </View>

        {/* Grid Kartu Sensor Utama */}
        <Text style={styles.sectionTitle}>Pembacaan Sensor Real-Time</Text>
        <View style={styles.grid}>
          {/* Kartu Gas CO (MQ-7) */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Wind size={20} color="#38BDF8" />
              <Text style={styles.cardLabel}>Gas CO (MQ-7)</Text>
            </View>
            <Text style={styles.cardValue}>{sensorData.co_raw}</Text>
            <Text style={styles.cardUnit}>ADC ({sensorData.co_volt.toFixed(2)} V)</Text>
          </View>

          {/* Kartu Suhu (DHT) */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Thermometer size={20} color="#FB923C" />
              <Text style={styles.cardLabel}>Suhu Ruang</Text>
            </View>
            <Text style={styles.cardValue}>{sensorData.temperature.toFixed(1)}°C</Text>
            <Text style={styles.cardUnit}>Celcius</Text>
          </View>

          {/* Kartu Kelembapan (DHT) */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Droplets size={20} color="#60A5FA" />
              <Text style={styles.cardLabel}>Kelembapan</Text>
            </View>
            <Text style={styles.cardValue}>{sensorData.humidity.toFixed(0)}%</Text>
            <Text style={styles.cardUnit}>Relatif (RH)</Text>
          </View>

          {/* Kartu Placeholder Sensor Berikutnya (MQ-135 / ZH03) */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Activity size={20} color="#A78BFA" />
              <Text style={styles.cardLabel}>Device ID</Text>
            </View>
            <Text style={[styles.cardValue, { fontSize: 16, marginTop: 8 }]}>
              {sensorData.device}
            </Text>
            <Text style={styles.cardUnit}>ESP32 Node</Text>
          </View>
        </View>

        {/* Panel Kontrol Exhaust Fan */}
        <Text style={styles.sectionTitle}>Kontrol Aktuator (Exhaust Fan)</Text>
        <View style={styles.controlCard}>
          <View style={styles.controlRow}>
            <View style={styles.controlInfo}>
              <Fan size={24} color="#38BDF8" />
              <View style={{ marginLeft: 12 }}>
                <Text style={styles.controlTitle}>Mode Otomatis (Sensor)</Text>
                <Text style={styles.controlSub}>
                  Kipas menyala otomatis saat gas terdeteksi
                </Text>
              </View>
            </View>
            <Switch
              value={isAutoMode}
              onValueChange={handleModeToggle}
              trackColor={{ false: '#334155', true: '#0284C7' }}
              thumbColor="#F8FAFC"
            />
          </View>

          <View style={styles.divider} />

          <View style={[styles.controlRow, { opacity: isAutoMode ? 0.5 : 1 }]}>
            <View style={styles.controlInfo}>
              <View style={{ marginLeft: 36 }}>
                <Text style={styles.controlTitle}>Sakelar Manual Kipas</Text>
                <Text style={styles.controlSub}>
                  {isAutoMode
                    ? 'Matikan Mode Otomatis untuk kontrol manual'
                    : manualFanState
                    ? 'Status Kipas: MENYALA'
                    : 'Status Kipas: MATI'}
                </Text>
              </View>
            </View>
            <Switch
              disabled={isAutoMode}
              value={manualFanState}
              onValueChange={handleFanToggle}
              trackColor={{ false: '#334155', true: '#10B981' }}
              thumbColor="#F8FAFC"
            />
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#F8FAFC',
  },
  subtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 24,
    gap: 14,
  },
  statusTextContainer: {
    flex: 1,
  },
  statusTitle: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  statusDesc: {
    color: '#E2E8F0',
    fontSize: 12,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#E2E8F0',
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 24,
  },
  card: {
    width: '48%',
    backgroundColor: '#1E293B',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  cardLabel: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '500',
  },
  cardValue: {
    color: '#F8FAFC',
    fontSize: 26,
    fontWeight: 'bold',
  },
  cardUnit: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 4,
  },
  controlCard: {
    backgroundColor: '#1E293B',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  controlInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 10,
  },
  controlTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
  },
  controlSub: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#334155',
    marginVertical: 10,
  },
});