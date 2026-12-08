import { Buffer } from 'buffer';
import process from 'process';
global.Buffer = Buffer;
global.process = process;

import React, { useEffect, useRef, useState } from 'react';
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import SensorRegistry, { BUILT_IN_SENSORS, type SensorDefinition } from '@/components/SensorRegistry';
import HistoryDashboard, { type HistoryRecord } from '@/components/HistoryDashboard';
import {
  Bell,
  Wind,
  Activity,
  Droplets,
  Flame,
  BrainCircuit,
  Wifi,
  WifiOff,
  Sun,
  Cloud,
  CloudSun,
  CloudRain,
  CloudDrizzle,
  CloudLightning,
  CloudSnow,
  Star,
  Cpu,
  Archive,
  Settings,
  CircleGauge,
} from 'lucide-react-native';

interface SensorData extends Record<string, number> {
  co_raw: number;
  pm25: number;
  temperature: number;
  humidity: number;
  alcohol: number;
  flammable: number;
}

interface CurrentWeather {
  temperature_2m: number;
  weather_code: number;
  is_day: number;
}

function getWeatherDescription(code: number) {
  if (code === 0) return 'Cerah';
  if (code <= 3) return code === 1 ? 'Cerah berawan' : 'Berawan';
  if (code === 45 || code === 48) return 'Berkabut';
  if (code <= 57) return 'Gerimis';
  if (code <= 67 || (code >= 80 && code <= 82)) return 'Hujan';
  if (code <= 77 || code === 85 || code === 86) return 'Bersalju';
  if (code >= 95) return 'Badai petir';
  return 'Cuaca berubah';
}

function WeatherIcon({ code, isDay }: { code: number; isDay: boolean }) {
  const Icon = code === 0
    ? isDay ? Sun : Cloud
    : code <= 3
      ? CloudSun
      : code === 45 || code === 48
        ? Cloud
        : code <= 57
          ? CloudDrizzle
          : code <= 67 || (code >= 80 && code <= 82)
            ? CloudRain
            : code <= 77 || code === 85 || code === 86
              ? CloudSnow
              : code >= 95
                ? CloudLightning
                : Cloud;

  return <Icon size={26} color="#C6B0FF" strokeWidth={1.8} />;
}

export default function AirQualityDashboard() {
  const [client, setClient] = useState<MqttClient | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [weather, setWeather] = useState<CurrentWeather | null>(null);
  const [weatherStatus, setWeatherStatus] = useState('Memuat cuaca…');
  const [customSensors, setCustomSensors] = useState<SensorDefinition[]>([]);
  const [sensorRegistryLoaded, setSensorRegistryLoaded] = useState(false);
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  const [sensorData, setSensorData] = useState<SensorData>({
    co_raw: 120,
    pm25: 18,
    temperature: 28.5,
    humidity: 62,
    alcohol: 45,
    flammable: 30,
  });
  const [receivedSensorKeys, setReceivedSensorKeys] = useState<Record<string, boolean>>({});

  const [isAutoMode, setIsAutoMode] = useState<boolean>(true);
  const [fanState, setFanState] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'home' | 'sensor' | 'riwayat' | 'pengaturan'>('home');
  const previousThresholdAlerts = useRef<Record<string, boolean>>({});
  const lastHistoryRecordAt = useRef(0);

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
          const parsed: Record<string, unknown> = JSON.parse(message.toString());
          const numericReadings = Object.fromEntries(
            Object.entries(parsed).filter(
              (entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])
            )
          );
          setSensorData((prev) => ({ ...prev, ...numericReadings }));
          setReceivedSensorKeys((prev) => ({
            ...prev,
            ...Object.fromEntries(Object.keys(numericReadings).map((key) => [key, true])),
          }));
          const now = Date.now();
          if (Object.keys(numericReadings).length > 0 && now - lastHistoryRecordAt.current >= 5 * 60 * 1000) {
            lastHistoryRecordAt.current = now;
            setHistoryRecords((previousRecords) => [
              { timestamp: new Date(now).toISOString(), readings: numericReadings },
              ...previousRecords,
            ].slice(0, 9000));
          }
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

  useEffect(() => {
    let isActive = true;
    AsyncStorage.getItem('@workshop-air-monitor/history')
      .then((storedRecords) => {
        if (!isActive || !storedRecords) return;
        const parsed: unknown = JSON.parse(storedRecords);
        if (Array.isArray(parsed)) {
          const validRecords = parsed.filter(
            (record): record is HistoryRecord =>
              typeof record?.timestamp === 'string' &&
              Number.isFinite(new Date(record.timestamp).getTime()) &&
              record.readings !== null &&
              typeof record.readings === 'object'
          );
          setHistoryRecords((currentRecords) => {
            const mergedRecords = new Map(
              [...currentRecords, ...validRecords].map((record) => [record.timestamp, record])
            );
            return [...mergedRecords.values()]
              .sort((first, second) => new Date(second.timestamp).getTime() - new Date(first.timestamp).getTime())
              .slice(0, 9000);
          });
          lastHistoryRecordAt.current = Math.max(
            lastHistoryRecordAt.current,
            ...validRecords.map((record) => new Date(record.timestamp).getTime()),
            0
          );
        }
      })
      .catch((error) => console.error('Gagal memuat riwayat sensor:', error))
      .finally(() => {
        if (isActive) setHistoryLoaded(true);
      });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (historyLoaded) {
      AsyncStorage.setItem('@workshop-air-monitor/history', JSON.stringify(historyRecords)).catch((error) =>
        console.error('Gagal menyimpan riwayat sensor:', error)
      );
    }
  }, [historyLoaded, historyRecords]);

  useEffect(() => {
    let isActive = true;
    AsyncStorage.getItem('@workshop-air-monitor/sensors')
      .then((storedSensors) => {
        if (!isActive || !storedSensors) return;
        const parsed: unknown = JSON.parse(storedSensors);
        if (Array.isArray(parsed)) setCustomSensors(parsed as SensorDefinition[]);
      })
      .catch((error) => console.error('Gagal memuat daftar sensor:', error))
      .finally(() => {
        if (isActive) setSensorRegistryLoaded(true);
      });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (sensorRegistryLoaded) {
      AsyncStorage.setItem('@workshop-air-monitor/sensors', JSON.stringify(customSensors)).catch((error) =>
        console.error('Gagal menyimpan daftar sensor:', error)
      );
    }
  }, [customSensors, sensorRegistryLoaded]);

  useEffect(() => {
    let isActive = true;

    const loadWeather = async () => {
      try {
        const response = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=1.4748&longitude=124.8421&current=temperature_2m,weather_code,is_day&timezone=Asia%2FMakassar'
        );
        if (!response.ok) throw new Error(`Weather request failed: ${response.status}`);

        const data = await response.json();
        if (isActive && data.current) {
          setWeather(data.current as CurrentWeather);
        } else if (isActive) {
          setWeatherStatus('Cuaca tidak tersedia');
        }
      } catch (error) {
        console.error('Gagal mengambil cuaca Manado:', error);
        if (isActive) setWeatherStatus('Cuaca tidak tersedia');
      }
    };

    void loadWeather();
    const refreshInterval = setInterval(loadWeather, 15 * 60 * 1000);

    return () => {
      isActive = false;
      clearInterval(refreshInterval);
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

  useEffect(() => {
    if (!client || !isConnected || !isAutoMode) return;

    const registeredSensors = [...BUILT_IN_SENSORS, ...customSensors];
    for (const sensor of registeredSensors) {
      if (sensor.threshold === null) continue;
      const value = sensorData[sensor.key];
      const exceeded = typeof value === 'number' && value > sensor.threshold;
      const wasExceeded = previousThresholdAlerts.current[sensor.key] ?? false;

      if (exceeded && !wasExceeded) {
        client.publish(
          TOPIC_CONTROL,
          JSON.stringify({ mode: 'AUTO', fan: 'ON' })
        );
        setFanState(true);
      }
      previousThresholdAlerts.current[sensor.key] = exceeded;
    }
  }, [client, customSensors, isAutoMode, isConnected, sensorData]);

  const addSensor = (sensor: SensorDefinition) => {
    setCustomSensors((currentSensors) => [...currentSensors, sensor]);
  };

  const removeSensor = (key: string) => {
    setCustomSensors((currentSensors) => currentSensors.filter((sensor) => sensor.key !== key));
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
          {activeTab === 'sensor' ? (
            <SensorRegistry
              sensorData={sensorData}
              receivedSensorKeys={receivedSensorKeys}
              isConnected={isConnected}
              customSensors={customSensors}
              onAddSensor={addSensor}
              onRemoveSensor={removeSensor}
            />
          ) : activeTab === 'riwayat' ? (
            <HistoryDashboard records={historyRecords} customSensors={customSensors} />
          ) : (
          <>
          
          {/* Header */}
          <View style={styles.header}>
            <View>
              <View style={styles.liveContainer}>
                <Text style={styles.appName}>Workshop air monitor</Text>
              </View>
              <View style={styles.liveContainer}>
                <Text style={styles.liveText}>LIVE</Text>
                <View style={[styles.dot, { backgroundColor: isConnected ? '#10B981' : '#EF4444' }]} />
              </View>
              <Text style={styles.dateText}>
                {new Date().toLocaleDateString('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </Text>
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
                <View style={styles.weatherInfo}>
                  <View style={styles.weatherIconBadge}>
                    {weather ? (
                      <WeatherIcon code={weather.weather_code} isDay={weather.is_day === 1} />
                    ) : (
                      <Cloud size={26} color="#C6B0FF" strokeWidth={1.8} />
                    )}
                  </View>
                  <View style={styles.weatherText}>
                    <Text style={styles.weatherCity}>Manado</Text>
                    <Text style={styles.weatherCondition} numberOfLines={1}>
                      {weather
                        ? `${getWeatherDescription(weather.weather_code)} · ${Math.round(weather.temperature_2m)}°C`
                        : weatherStatus}
                    </Text>
                  </View>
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
          </>
          )}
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

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('pengaturan')}>
          <Settings size={22} color={activeTab === 'pengaturan' ? '#B59AEF' : '#9BA9C4'} />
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
    fontSize: 14,
    fontWeight: '800',
    color: '#FFF',
    letterSpacing: 0.8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 2,
  },
  appName: {
    fontSize: 26,
    fontWeight: '700',
    color: '#FFF',
  },
  dateText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#F1EDFF',
    marginTop: 5,
    letterSpacing: 0.2,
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
    gap: 80,
    marginBottom: 10,
    marginLeft: 10,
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
  weatherInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginLeft: 4,
    minWidth: 0,
  },
  weatherIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(181, 154, 239, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherText: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  weatherCity: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFF',
  },
  weatherCondition: {
    fontSize: 11,
    color: '#D8D0F1',
    marginTop: 3,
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
