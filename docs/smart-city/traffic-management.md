---
sidebar_position: 1
---

# 교통 관리 시스템

## 개요

실시간 교통 데이터를 분석하여 신호 최적화, 혼잡 예측, 긴급 차량 우선 통과를 자동화하는 멀티 에이전트 스마트 교통 시스템입니다.

## 사용자 스토리

### 시나리오: 실시간 교통 최적화

> **도시 교통 관제 센터**에서 출퇴근 시간대 교통 혼잡을 최소화하고자 합니다.

1. **Sensor Agent**가 도로 센서, CCTV, 차량 GPS에서 실시간 데이터 수집
2. **Flow Agent**가 교통량, 속도, 밀도 분석
3. **Prediction Agent**가 향후 30분 교통 상황 예측
4. **Signal Agent**가 신호 주기 동적 조정
5. **Routing Agent**가 우회 경로 추천 및 안내
6. **Emergency Agent**가 긴급 차량 경로 우선 확보
7. **Report Agent**가 교통 상황 요약 및 리포트 생성

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Traffic Control Center                            │
│                   (Vue3 + Quasar + Three.js)                        │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │  Map View    │ │  Traffic Stats │ │   3D City Simulation       │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Signal Ctrl  │ │  Predictions   │ │   Incident Panel           │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    FastAPI Traffic Server
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                   LangGraph Traffic Orchestrator                     │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │ Sensor  │   │  Flow   │   │Prediction│  │ Signal  │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │ Routing │   │Emergency│   │ Report  │   │Incident │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │ IoT Hub │            │ Traffic │            │   Map   │
   │         │            │   DB    │            │ Service │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Sensor Agent

```python
class SensorAgent:
    """
    교통 센서 데이터 수집 및 정규화
    """
    def __init__(self):
        self.iot_hub = IoTHub()
        self.data_quality = DataQualityChecker()

    async def collect(self) -> TrafficData:
        # 다양한 소스에서 데이터 수집
        sources = await asyncio.gather(
            self.collect_loop_detectors(),
            self.collect_cctv_counts(),
            self.collect_probe_vehicles(),
            self.collect_connected_vehicles()
        )

        # 데이터 품질 검사
        validated = []
        for source_data in sources:
            quality = self.data_quality.check(source_data)
            if quality.passed:
                validated.append(source_data)
            else:
                await self.report_quality_issue(source_data, quality)

        # 데이터 융합
        fused = self.fuse_data(validated)

        return TrafficData(
            timestamp=datetime.now(),
            road_segments=fused.segments,
            intersections=fused.intersections,
            data_quality_score=self.calculate_overall_quality(validated)
        )

    async def collect_loop_detectors(self) -> LoopDetectorData:
        """루프 감지기 데이터 수집"""
        detectors = await self.iot_hub.query(
            device_type="loop_detector"
        )

        measurements = []
        for detector in detectors:
            data = await detector.get_latest()
            measurements.append(LoopMeasurement(
                detector_id=detector.id,
                location=detector.location,
                volume=data.vehicle_count,
                occupancy=data.occupancy,
                speed=data.average_speed,
                timestamp=data.timestamp
            ))

        return LoopDetectorData(measurements=measurements)

    async def collect_cctv_counts(self) -> CCTVData:
        """CCTV 영상 분석 기반 차량 카운트"""
        cameras = await self.iot_hub.query(device_type="traffic_camera")

        counts = []
        for camera in cameras:
            # 엣지 컴퓨팅으로 차량 카운트
            frame = await camera.get_latest_frame()
            analysis = await self.vision_model.count_vehicles(frame)

            counts.append(CCTVCount(
                camera_id=camera.id,
                location=camera.location,
                vehicle_count=analysis.count,
                vehicle_types=analysis.types,
                queue_length=analysis.queue_length,
                timestamp=datetime.now()
            ))

        return CCTVData(counts=counts)
```

### 2. Flow Agent

```python
class FlowAgent:
    """
    교통 흐름 분석
    """
    async def analyze(
        self,
        data: TrafficData
    ) -> FlowAnalysis:
        results = {}

        for segment in data.road_segments:
            # 기본 교통 흐름 지표 계산
            flow_rate = self.calculate_flow(segment)
            density = self.calculate_density(segment)
            speed = segment.average_speed

            # 서비스 수준 (LOS) 결정
            los = self.determine_los(flow_rate, density, speed)

            # 혼잡 여부 판단
            congestion = self.detect_congestion(
                current_speed=speed,
                free_flow_speed=segment.free_flow_speed,
                density=density
            )

            results[segment.id] = SegmentAnalysis(
                flow_rate=flow_rate,
                density=density,
                speed=speed,
                level_of_service=los,
                congestion=congestion,
                trend=self.calculate_trend(segment.id)
            )

        # 교차로 분석
        intersection_analysis = await self.analyze_intersections(
            data.intersections
        )

        return FlowAnalysis(
            segments=results,
            intersections=intersection_analysis,
            overall_congestion_index=self.calculate_city_index(results),
            hotspots=self.identify_hotspots(results)
        )

    def determine_los(
        self,
        flow: float,
        density: float,
        speed: float
    ) -> str:
        """서비스 수준 결정 (A~F)"""
        # HCM(Highway Capacity Manual) 기준
        if density < 7:
            return "A"  # 자유 흐름
        elif density < 11:
            return "B"  # 안정 흐름
        elif density < 16:
            return "C"  # 안정 흐름 (제한적)
        elif density < 22:
            return "D"  # 불안정 흐름
        elif density < 28:
            return "E"  # 용량 수준
        else:
            return "F"  # 정체
```

### 3. Prediction Agent

```python
class PredictionAgent:
    """
    교통 상황 예측
    """
    def __init__(self):
        self.models = {
            "short_term": ShortTermModel(),   # 15-30분
            "medium_term": MediumTermModel(), # 1-2시간
            "long_term": LongTermModel()      # 1일
        }

    async def predict(
        self,
        current: FlowAnalysis,
        horizon: timedelta
    ) -> TrafficPrediction:
        # 적절한 모델 선택
        model = self.select_model(horizon)

        # 특성 준비
        features = await self.prepare_features(current)

        # 예측 실행
        predictions = await model.predict(
            features=features,
            horizon=horizon
        )

        # LLM으로 예측 해석
        interpretation = await self.llm.interpret(
            current=current,
            predictions=predictions,
            prompt="""
            교통 예측 결과를 분석하세요:

            1. 주요 변화 예상 지점
            2. 혼잡 악화/완화 예상
            3. 원인 분석
            4. 권장 조치

            교통 관제사가 이해하기 쉽게 설명하세요.
            """
        )

        return TrafficPrediction(
            horizon=horizon,
            predictions=predictions,
            confidence=self.calculate_confidence(predictions),
            interpretation=interpretation,
            recommended_actions=interpretation.actions
        )

    async def prepare_features(
        self,
        current: FlowAnalysis
    ) -> PredictionFeatures:
        """예측 모델용 특성 준비"""
        # 시간 특성
        now = datetime.now()
        time_features = TimeFeatures(
            hour=now.hour,
            day_of_week=now.weekday(),
            is_holiday=await self.check_holiday(now),
            is_rush_hour=self.is_rush_hour(now)
        )

        # 이력 특성
        historical = await self.get_historical_patterns(
            current.segments.keys(),
            now
        )

        # 이벤트 특성
        events = await self.get_nearby_events(now)

        # 날씨 특성
        weather = await self.get_weather()

        return PredictionFeatures(
            current_flow=current,
            time_features=time_features,
            historical_patterns=historical,
            events=events,
            weather=weather
        )
```

### 4. Signal Agent

```python
class SignalAgent:
    """
    신호 최적화 및 제어
    """
    async def optimize(
        self,
        flow: FlowAnalysis,
        prediction: TrafficPrediction
    ) -> SignalPlan:
        optimized_signals = {}

        for intersection_id, analysis in flow.intersections.items():
            # 현재 신호 계획
            current_plan = await self.get_current_plan(intersection_id)

            # 최적 신호 계산
            optimal = await self.calculate_optimal_timing(
                intersection=analysis,
                prediction=prediction.get_intersection(intersection_id),
                current_plan=current_plan
            )

            # 변경 필요 여부 확인
            if self.should_change(current_plan, optimal):
                optimized_signals[intersection_id] = optimal

        # 네트워크 수준 조정 (녹색파)
        coordinated = await self.coordinate_signals(
            optimized_signals,
            flow.hotspots
        )

        return SignalPlan(
            signals=coordinated,
            effective_time=datetime.now() + timedelta(seconds=10),
            expected_improvement=self.estimate_improvement(
                flow, coordinated
            )
        )

    async def calculate_optimal_timing(
        self,
        intersection: IntersectionAnalysis,
        prediction: Optional[IntersectionPrediction],
        current_plan: SignalTiming
    ) -> SignalTiming:
        """Webster 공식 기반 최적 신호 계산"""
        # 각 방향별 포화 교통량 비율 계산
        y_ratios = {}
        for approach in intersection.approaches:
            y_ratios[approach.direction] = (
                approach.volume / approach.saturation_flow
            )

        # 총 손실 시간
        total_lost = sum(
            p.yellow_time + p.all_red for p in current_plan.phases
        )

        # 최적 주기 길이 (Webster 공식)
        Y = sum(max(y_ratios[d] for d in p.directions)
                for p in current_plan.phases)

        optimal_cycle = (1.5 * total_lost + 5) / (1 - Y)
        optimal_cycle = max(60, min(180, optimal_cycle))  # 제한

        # 녹색 시간 배분
        phases = []
        remaining_green = optimal_cycle - total_lost

        for phase in current_plan.phases:
            phase_y = max(y_ratios[d] for d in phase.directions)
            green_time = (phase_y / Y) * remaining_green

            phases.append(SignalPhase(
                directions=phase.directions,
                green_time=green_time,
                yellow_time=phase.yellow_time,
                all_red=phase.all_red
            ))

        return SignalTiming(
            cycle_length=optimal_cycle,
            phases=phases
        )

    async def coordinate_signals(
        self,
        signals: Dict[str, SignalTiming],
        hotspots: List[str]
    ) -> Dict[str, SignalTiming]:
        """신호 연동 (녹색파 최적화)"""
        # 주요 간선도로 식별
        arterials = await self.identify_arterials(signals.keys())

        for arterial in arterials:
            # 간선도로 신호 오프셋 최적화
            offsets = self.calculate_offsets(
                intersections=arterial.intersections,
                signals=signals,
                target_speed=arterial.design_speed
            )

            for intersection_id, offset in offsets.items():
                signals[intersection_id].offset = offset

        return signals
```

### 5. Emergency Agent

```python
class EmergencyAgent:
    """
    긴급 차량 우선 통과 시스템
    """
    async def handle_emergency(
        self,
        emergency: EmergencyVehicle
    ) -> EmergencyRoute:
        # 최적 경로 계산
        route = await self.calculate_route(
            origin=emergency.current_location,
            destination=emergency.destination,
            vehicle_type=emergency.type,
            priority=emergency.priority
        )

        # 경로 상 신호 선점 계획
        preemption_plan = await self.plan_preemption(route)

        # 교통 정보 시스템 연동
        await self.broadcast_alert(route, emergency)

        # 신호 선점 실행
        for signal in preemption_plan.signals:
            await self.preempt_signal(
                signal_id=signal.id,
                direction=signal.preempt_direction,
                duration=signal.duration
            )

        return EmergencyRoute(
            route=route,
            estimated_time=route.estimated_time,
            preemption_plan=preemption_plan,
            status="active"
        )

    async def calculate_route(
        self,
        origin: Location,
        destination: Location,
        vehicle_type: str,
        priority: int
    ) -> Route:
        """긴급 차량 최적 경로 계산"""
        # 현재 교통 상황 고려
        traffic = await self.get_current_traffic()

        # 긴급 차량 경로 최적화 (시간 최소화)
        graph = self.build_routing_graph(traffic)

        # 신호 선점 가능성 고려
        preemptible_intersections = await self.get_preemptible(
            vehicle_type
        )

        route = self.shortest_path(
            graph,
            origin,
            destination,
            preemptible=preemptible_intersections,
            priority=priority
        )

        return route

    async def preempt_signal(
        self,
        signal_id: str,
        direction: str,
        duration: int
    ):
        """신호 선점 실행"""
        # 현재 신호 상태 저장
        current_state = await self.signal_controller.get_state(signal_id)

        # 선점 모드 진입
        await self.signal_controller.enter_preemption(
            signal_id=signal_id,
            preempt_phase=direction,
            duration=duration
        )

        # 선점 종료 후 정상 복귀 스케줄
        asyncio.create_task(
            self.restore_signal(signal_id, current_state, duration)
        )
```

## 기술 구현

### Three.js 3D 도시 교통 시각화

```typescript
// TrafficVisualization.vue
<template>
  <div class="traffic-dashboard">
    <!-- 3D 도시 뷰 -->
    <div ref="cityView" class="city-view" />

    <!-- 교통 상황 패널 -->
    <div class="traffic-panel">
      <q-card>
        <q-card-section>
          <div class="text-h6">실시간 교통 현황</div>
          <div class="congestion-index">
            <q-circular-progress
              :value="congestionIndex"
              size="80px"
              :thickness="0.2"
              :color="getCongestionColor(congestionIndex)"
              track-color="grey-3"
            >
              {{ congestionIndex }}%
            </q-circular-progress>
          </div>
        </q-card-section>

        <q-card-section>
          <div class="text-subtitle2">혼잡 구간</div>
          <q-list dense>
            <q-item v-for="hotspot in hotspots" :key="hotspot.id">
              <q-item-section>
                <q-item-label>{{ hotspot.name }}</q-item-label>
                <q-item-label caption>{{ hotspot.congestionLevel }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-card-section>
      </q-card>
    </div>

    <!-- 긴급 차량 알림 -->
    <emergency-alert
      v-if="activeEmergency"
      :emergency="activeEmergency"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls'

const cityView = ref<HTMLDivElement>()
const congestionIndex = ref(0)
const hotspots = ref([])
const activeEmergency = ref(null)

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let roadNetwork: Map<string, THREE.Mesh> = new Map()
let vehicles: Map<string, THREE.Object3D> = new Map()

onMounted(() => {
  initScene()
  loadCityModel()
  connectToTrafficServer()
  animate()
})

function initScene() {
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x1a1a2e)

  camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 10000)
  camera.position.set(500, 500, 500)
  camera.lookAt(0, 0, 0)

  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(cityView.value!.clientWidth, cityView.value!.clientHeight)
  cityView.value!.appendChild(renderer.domElement)

  const controls = new MapControls(camera, renderer.domElement)
  controls.enableDamping = true

  // 조명
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.3)
  scene.add(ambientLight)

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(500, 1000, 500)
  scene.add(directionalLight)
}

async function loadCityModel() {
  // 도로망 로드
  const roadData = await fetch('/api/traffic/road-network').then(r => r.json())

  roadData.segments.forEach((segment: RoadSegment) => {
    const geometry = createRoadGeometry(segment)
    const material = new THREE.MeshStandardMaterial({
      color: 0x444444,
      roughness: 0.8
    })

    const road = new THREE.Mesh(geometry, material)
    road.userData = { segmentId: segment.id }
    scene.add(road)
    roadNetwork.set(segment.id, road)
  })

  // 건물 로드 (간략화)
  const buildingData = await fetch('/api/city/buildings').then(r => r.json())

  buildingData.forEach((building: Building) => {
    const geometry = new THREE.BoxGeometry(
      building.width,
      building.height,
      building.depth
    )
    const material = new THREE.MeshStandardMaterial({
      color: 0x666666
    })

    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(building.x, building.height / 2, building.z)
    scene.add(mesh)
  })
}

function connectToTrafficServer() {
  const ws = new WebSocket('ws://localhost:8000/ws/traffic')

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data)

    switch (data.type) {
      case 'traffic_update':
        updateTrafficVisualization(data.traffic)
        break
      case 'congestion_update':
        congestionIndex.value = data.index
        hotspots.value = data.hotspots
        break
      case 'emergency_vehicle':
        handleEmergencyVehicle(data.emergency)
        break
      case 'signal_change':
        updateSignalVisualization(data.signals)
        break
    }
  }
}

function updateTrafficVisualization(traffic: TrafficData) {
  traffic.segments.forEach((segment: SegmentTraffic) => {
    const road = roadNetwork.get(segment.id)
    if (road) {
      // 혼잡도에 따른 색상 변경
      const material = road.material as THREE.MeshStandardMaterial
      material.color.setHex(getTrafficColor(segment.congestionLevel))

      // 차량 밀도 시각화
      updateVehicles(segment)
    }
  })
}

function getTrafficColor(level: number): number {
  if (level < 0.3) return 0x00ff00  // 녹색 - 원활
  if (level < 0.5) return 0xffff00  // 노란색 - 서행
  if (level < 0.7) return 0xff8800  // 주황색 - 혼잡
  return 0xff0000  // 빨간색 - 정체
}

function handleEmergencyVehicle(emergency: EmergencyData) {
  activeEmergency.value = emergency

  // 긴급 차량 경로 하이라이트
  emergency.route.segments.forEach((segmentId: string) => {
    const road = roadNetwork.get(segmentId)
    if (road) {
      // 깜빡이는 효과
      flashRoad(road)
    }
  })

  // 긴급 차량 아이콘 추가
  addEmergencyVehicle(emergency)
}

function flashRoad(road: THREE.Mesh) {
  const originalColor = (road.material as THREE.MeshStandardMaterial).color.getHex()

  let flashCount = 0
  const flash = setInterval(() => {
    const material = road.material as THREE.MeshStandardMaterial
    material.color.setHex(flashCount % 2 === 0 ? 0xff0000 : originalColor)
    flashCount++

    if (flashCount > 10) {
      clearInterval(flash)
      material.color.setHex(originalColor)
    }
  }, 500)
}

function animate() {
  requestAnimationFrame(animate)

  // 차량 애니메이션
  vehicles.forEach((vehicle) => {
    if (vehicle.userData.moving) {
      moveVehicle(vehicle)
    }
  })

  renderer.render(scene, camera)
}
</script>
```

## 모니터링

### 교통 시스템 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("traffic_management")

# 평균 통행 시간
travel_time = meter.create_histogram(
    "traffic.travel_time",
    description="평균 통행 시간",
    unit="seconds"
)

# 혼잡 지수
congestion_index = meter.create_gauge(
    "traffic.congestion_index",
    description="도시 혼잡 지수 (0-100)"
)

# 신호 최적화 효과
signal_optimization_effect = meter.create_gauge(
    "traffic.signal_optimization_effect",
    description="신호 최적화로 인한 지연 감소율"
)

# 긴급 차량 응답 시간
emergency_response_time = meter.create_histogram(
    "traffic.emergency_response_time",
    description="긴급 차량 응답 시간",
    unit="seconds"
)
```

## 확장 포인트

1. **자율주행차 통합**: V2X 통신으로 자율주행차와 연동
2. **대중교통 연계**: 버스/지하철 도착 정보 연동
3. **주차 관리**: 주차장 유도 및 예약 시스템
4. **환경 연계**: 대기질에 따른 교통 제한
