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
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
import mqtt, { MqttClient } from 'mqtt';
import {
  Bell,
  Wind,
  Activity,
  Droplets,
  Flame,
  BrainCircuit,
  Wifi,
  WifiOff,
  Star,
  Cpu,
  Archive,
  BellRing,
  UserRound,
  CircleGauge,
} from 'lucide-react-native';

interface SensorData {
  co_raw: number;
  pm25: number;
  temperature: number;
  humidity: number;
  alcohol: number;
  flammable: number;
}

export default function AirQualityDashboard() {
  const [client, setClient] = useState<MqttClient | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);

  const [sensorData, setSensorData] = useState<SensorData>({
    co_raw: 120,
    pm25: 18,
    temperature: 28.5,
    humidity: 62,
    alcohol: 45,
    flammable: 30,
  });

  const [isAutoMode, setIsAutoMode] = useState<boolean>(true);
  const [fanState, setFanState] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'home' | 'sensor' | 'riwayat' | 'notifikasi' | 'pengaturan'>('home');

  const TOPIC_SENSOR = 'workshop/fab/air_quality';
  const TOPIC_CONTROL = 'workshop/fab/exhaust_control';

  useEffect(() => {
    const brokerUrl = 'wss://broker.hivemq.com:8884/mqtt';
    const mqttClient = mqtt.connect(brokerUrl, {
      clientId: 'MobileApp_' + Math.random().toString(16).substring(2, 8),
      clean: true,
      reconnectPeriod: 3000,
    });

    mqttClient.on('connect', () => {
      setIsConnected(true);
      mqttClient.subscribe(TOPIC_SENSOR);
    });

    mqttClient.on('message', (topic, message) => {
      if (topic === TOPIC_SENSOR) {
        try {
          const parsed = JSON.parse(message.toString());
          setSensorData((prev) => ({ ...prev, ...parsed }));
        } catch (error) {
          console.error('Error parsing JSON:', error);
        }
      }
    });

    mqttClient.on('close', () => setIsConnected(false));
    mqttClient.on('error', () => setIsConnected(false));

    setClient(mqttClient);

    return () => {
      mqttClient.end();
    };
  }, []);

  const handleFanControl = (auto: boolean, on: boolean) => {
    if (client && isConnected) {
      client.publish(
        TOPIC_CONTROL,
        JSON.stringify({ mode: auto ? 'AUTO' : 'MANUAL', fan: on ? 'ON' : 'OFF' })
      );
    }
  };

  const getAirQualityStatus = () => {
    const maxVal = Math.max(sensorData.co_raw / 10, sensorData.pm25, sensorData.flammable / 5);
    if (maxVal > 150) return { label: 'Bahaya', color: '#EF4444', desc: 'Segera nyalakan exhaust fan', progress: 0.9 };
    if (maxVal > 80) return { label: 'Sedang', color: '#F59E0B', desc: 'Udara sedikit tercemar', progress: 0.6 };
    return { label: 'Aman', color: '#262345', desc: 'Kualitas udara baik', progress: 0.35 };
  };

  const aq = getAirQualityStatus();

  const gaugeSize = 105;
  const strokeWidth = 10;
  const radius = (gaugeSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - aq.progress * circumference;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <LinearGradient colors={['#9A8ADD', '#7667BC', '#101A3B']} locations={[0, 0.48, 1]} style={StyleSheet.absoluteFill} />

      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          {/* Header */}
          <View style={styles.header}>
            <View>
              <View style={styles.liveContainer}>
                <Text style={styles.liveText}>LIVE</Text>
                <View style={[styles.dot, { backgroundColor: isConnected ? '#10B981' : '#EF4444' }]} />
              </View>
              <Text style={styles.appName}>Workshop air monitor</Text>
              <Text style={styles.dateText}>Tuesday, October 26</Text>
            </View>
            <TouchableOpacity style={styles.notificationBtn}>
              <Bell size={24} color="#FFF" />
              <View style={styles.notificationDot} />
            </TouchableOpacity>
          </View>

          {/* Section: Pembacaan Real-Time */}
          <Text style={styles.sectionTitle}>Pembacaan Real-Time</Text>

          <View style={styles.realTimeContainer}>
            {/* Kartu Utama: Gauge Kualitas Udara */}
            <LinearGradient colors={['#F9F7FF', '#E6E1FA']} style={styles.mainGaugeCard}>
              <View style={styles.gaugeWrapper}>
                <Svg width={gaugeSize} height={gaugeSize}>
                  <Defs>
                    <SvgGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1">
                      <Stop offset="0%" stopColor={aq.color} />
                      <Stop offset="100%" stopColor="#8B5CF6" />
                    </SvgGradient>
                  </Defs>
                  <Circle
                    cx={gaugeSize / 2}
                    cy={gaugeSize / 2}
                    r={radius}
                    stroke="rgba(255, 255, 255, 0.1)"
                    strokeWidth={strokeWidth}
                    fill="none"
                  />
                  <Circle
                    cx={gaugeSize / 2}
                    cy={gaugeSize / 2}
                    r={radius}
                    stroke="url(#gaugeGrad)"
                    strokeWidth={strokeWidth}
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="none"
                    transform={`rotate(-90 ${gaugeSize / 2} ${gaugeSize / 2})`}
                  />
                </Svg>
              <View style={[StyleSheet.absoluteFill, styles.gaugeInnerContent]}>
                  <CircleGauge size={40} color="#7563B8" strokeWidth={1.8} />
                </View>
              </View>
              <Text style={[styles.aqStatus, { color: aq.color }]}>{aq.label}</Text>
              <Text style={styles.aqSubtitle}>{aq.desc}</Text>
            </LinearGradient>

            {/* Kolom Kanan: Gas CO & PM2.5 */}
            <View style={styles.rightCardsCol}>
              <LinearGradient colors={['#FFFFFF', '#F0EDFA']} style={styles.smallCard}>
                <View style={styles.cardTopRow}>
                  <Text style={styles.cardTitle}>Gas CO</Text>
                  <Wind size={23} color="#7968BD" strokeWidth={2.2} />
                </View>
                <View style={styles.cardBottomRow}>
                  <Text style={styles.cardValue}>{sensorData.co_raw}</Text>
                  <Text style={styles.cardUnit}>ppm</Text>
                </View>
              </LinearGradient>

              <LinearGradient colors={['#FFFFFF', '#F0EDFA']} style={styles.smallCard}>
                <View style={styles.cardTopRow}>
                  <Text style={styles.cardTitle}>Partikel PM2.5</Text>
                  <Activity size={23} color="#7968BD" strokeWidth={2.2} />
                </View>
                <View style={styles.cardBottomRow}>
                  <Text style={styles.cardValue}>{sensorData.pm25}</Text>
                  <Text style={styles.cardUnit}>µg/m³</Text>
                </View>
              </LinearGradient>
            </View>
          </View>

          {/* Section: ESP32 Control & Suhu */}
          <View style={styles.espCardContainer}>
            <LinearGradient colors={['#102143', '#0B1835']} style={styles.espCard}>
              <View style={styles.espCardHeader}>
                <Text style={styles.espTitle}>ESP32-Workshop air monitor</Text>
                <View style={styles.wifiBadge}>
                  {isConnected ? <Wifi size={14} color="#34D399" /> : <WifiOff size={14} color="#EF4444" />}
                </View>
              </View>

              <View style={styles.tempRow}>
                <View style={styles.tempValueContainer}>
                  <Text style={styles.tempValue}>{sensorData.temperature.toFixed(1)}</Text>
                  <Text style={styles.tempDegree}>°C</Text>
                </View>
                <View style={styles.tempLabelContainer}>
                  <Text style={styles.tempLabel}>Suhu Ruang</Text>
                  <View style={styles.tempUnderline} />
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.fanControlRow}>
                <View>
                  <Text style={styles.fanLabel}>EXHAUST FAN</Text>
                  <Text style={styles.fanSub}>{isAutoMode ? 'Mode: Otomatis' : 'Mode: Manual (Mati/Hidup)'}</Text>
                </View>
                <View style={styles.switchWrapper}>
                  <Text style={styles.switchLabel}>{isAutoMode ? 'Otomatis' : 'Manual'}</Text>
                  <Switch
                    value={isAutoMode}
                    onValueChange={(val) => {
                      setIsAutoMode(val);
                      handleFanControl(val, fanState);
                    }}
                    trackColor={{ false: '#334155', true: '#8B5CF6' }}
                    thumbColor="#FFF"
                  />
                </View>
              </View>
            </LinearGradient>
          </View>

          {/* Section: Sensor Lainnya */}
          <Text style={styles.sectionTitle}>Sensor lainnya</Text>
          <View style={styles.otherSensorsGrid}>
            <LinearGradient colors={['rgba(18, 35, 69, 0.92)', 'rgba(12, 27, 57, 0.98)']} style={styles.otherSensorCard}>
              <Droplets size={26} color="#60A5FA" />
              <Text style={styles.otherSensorVal}>{sensorData.humidity}%</Text>
              <Text style={styles.otherSensorName}>Kelembapan</Text>
            </LinearGradient>

            <LinearGradient colors={['rgba(18, 35, 69, 0.92)', 'rgba(12, 27, 57, 0.98)']} style={styles.otherSensorCard}>
              <BrainCircuit size={26} color="#B59AEF" />
              <Text style={styles.otherSensorVal}>{sensorData.alcohol} ppm</Text>
              <Text style={styles.otherSensorName}>Alkohol</Text>
            </LinearGradient>

            <LinearGradient colors={['rgba(18, 35, 69, 0.92)', 'rgba(12, 27, 57, 0.98)']} style={styles.otherSensorCard}>
              <Flame size={26} color="#B59AEF" />
              <Text style={styles.otherSensorVal}>{sensorData.flammable} ppm</Text>
              <Text style={styles.otherSensorName}>Flammable</Text>
            </LinearGradient>
          </View>

        </ScrollView>
      </SafeAreaView>

      {/* Bottom Tab Navigation */}
      <View style={styles.bottomTabContainer}>
        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('home')}>
          <Star size={22} fill={activeTab === 'home' ? '#B59AEF' : 'transparent'} color={activeTab === 'home' ? '#B59AEF' : '#9BA9C4'} />
          <Text style={[styles.tabText, { color: activeTab === 'home' ? '#B59AEF' : '#9BA9C4' }]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('sensor')}>
          <Cpu size={22} color={activeTab === 'sensor' ? '#B59AEF' : '#9BA9C4'} />
          <Text style={[styles.tabText, { color: activeTab === 'sensor' ? '#B59AEF' : '#9BA9C4' }]}>Sensor</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('riwayat')}>
          <Archive size={22} color={activeTab === 'riwayat' ? '#B59AEF' : '#9BA9C4'} />
          <Text style={[styles.tabText, { color: activeTab === 'riwayat' ? '#B59AEF' : '#9BA9C4' }]}>Riwayat</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('notifikasi')}>
          <BellRing size={22} color={activeTab === 'notifikasi' ? '#B59AEF' : '#9BA9C4'} />
          <Text style={[styles.tabText, { color: activeTab === 'notifikasi' ? '#B59AEF' : '#9BA9C4' }]}>Notifikasi</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('pengaturan')}>
          <UserRound size={22} color={activeTab === 'pengaturan' ? '#B59AEF' : '#9BA9C4'} />
          <Text style={[styles.tabText, { color: activeTab === 'pengaturan' ? '#B59AEF' : '#9BA9C4' }]}>Pengaturan</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101A3B',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 110,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 25,
  },
  liveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveText: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFF',
    letterSpacing: 1.2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 2,
  },
  appName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#E0DBFF',
    marginTop: 4,
  },
  dateText: {
    fontSize: 12,
    color: '#9E94D6',
    marginTop: 2,
  },
  notificationBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationDot: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#EF4444',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 14,
    marginTop: 5,
  },
  realTimeContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  mainGaugeCard: {
    flex: 1,
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(74, 60, 122, 0.12)',
  },
  gaugeWrapper: {
    width: 105,
    height: 105,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  gaugeInnerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  aqStatus: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 4,
  },
  aqSubtitle: {
    fontSize: 11,
    color: '#514D6C',
    marginTop: 2,
    textAlign: 'center',
  },
  rightCardsCol: {
    width: '45%',
    gap: 12,
  },
  smallCard: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(74, 60, 122, 0.1)',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#292644',
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 8,
  },
  cardValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#282443',
  },
  cardUnit: {
    fontSize: 11,
    color: '#68637F',
  },
  espCardContainer: {
    marginBottom: 24,
  },
  espCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  espCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  espTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B0A8DE',
  },
  wifiBadge: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  tempRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 14,
  },
  tempValueContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tempValue: {
    fontSize: 38,
    fontWeight: '800',
    color: '#FFF',
    letterSpacing: -1,
  },
  tempDegree: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFF',
    marginTop: 4,
  },
  tempLabelContainer: {
    justifyContent: 'center',
  },
  tempLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFF',
  },
  tempUnderline: {
    height: 2,
    backgroundColor: '#A88CE3',
    marginTop: 4,
    borderRadius: 1,
    width: 65,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    marginVertical: 10,
  },
  fanControlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  fanLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D1C4E9',
    letterSpacing: 0.8,
  },
  fanSub: {
    fontSize: 10,
    color: '#9E94D6',
    marginTop: 2,
  },
  switchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B0A8DE',
  },
  otherSensorsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  otherSensorCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  otherSensorVal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFF',
    marginTop: 8,
    marginBottom: 2,
  },
  otherSensorName: {
    fontSize: 10,
    color: '#B0A8DE',
  },
  bottomTabContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: '#0B1733',
    borderTopWidth: 1,
    borderTopColor: 'rgba(167, 144, 221, 0.24)',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: 15,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  tabText: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 4,
  },
});
