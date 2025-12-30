---
sidebar_position: 2
---

# 에너지 최적화 시스템

## 개요

스마트 그리드, 재생 에너지, 건물 에너지 관리를 통합하여 도시 전체의 에너지 효율을 최적화하는 멀티 에이전트 에너지 관리 시스템입니다.

## 사용자 스토리

### 시나리오: 피크 부하 관리

> **도시 에너지 관리자**가 폭염으로 인한 전력 피크 부하를 관리해야 합니다.

1. **Forecast Agent**가 날씨, 이벤트, 이력 기반 전력 수요 예측
2. **Generation Agent**가 재생 에너지 발전량 예측 (태양광, 풍력)
3. **Balance Agent**가 수요-공급 균형 분석
4. **Storage Agent**가 에너지 저장 장치 충방전 스케줄링
5. **Demand Agent**가 수요 반응 프로그램 실행
6. **Building Agent**가 건물별 에너지 최적화
7. **Grid Agent**가 배전망 최적화 및 안정성 확보
8. **Report Agent**가 에너지 현황 대시보드 업데이트

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Energy Management Center                          │
│                   (Vue3 + Quasar + Three.js)                        │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Grid Overview│ │ Generation Mix │ │   3D Energy Flow           │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Demand Graph │ │ Storage Status │ │   Cost Analysis            │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    FastAPI Energy Server
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                   LangGraph Energy Orchestrator                      │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Forecast │   │Genera-  │   │ Balance │   │ Storage │
    │  Agent  │   │ tion    │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │ Demand  │   │Building │   │  Grid   │   │ Report  │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │  SCADA  │            │   BMS   │            │ Weather │
   │ System  │            │ Systems │            │   API   │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Forecast Agent

```python
class ForecastAgent:
    """
    에너지 수요 및 재생 에너지 발전량 예측
    """
    def __init__(self):
        self.demand_model = DemandForecastModel()
        self.generation_model = GenerationForecastModel()

    async def forecast_demand(
        self,
        horizon: timedelta
    ) -> DemandForecast:
        # 특성 준비
        features = await self.prepare_features()

        # 수요 예측
        forecast = await self.demand_model.predict(
            features=features,
            horizon=horizon
        )

        # 피크 시간 식별
        peaks = self.identify_peaks(forecast)

        # LLM으로 예측 해석
        interpretation = await self.llm.interpret(
            forecast=forecast,
            features=features,
            prompt="""
            전력 수요 예측 결과를 분석하세요:

            1. 예상 피크 시간과 수요량
            2. 주요 영향 요인 (날씨, 이벤트 등)
            3. 과거 대비 변화
            4. 주의가 필요한 시점

            에너지 관리자가 의사결정하기 쉽게 요약하세요.
            """
        )

        return DemandForecast(
            horizon=horizon,
            predictions=forecast,
            peak_times=peaks,
            interpretation=interpretation
        )

    async def forecast_renewable(
        self,
        horizon: timedelta
    ) -> RenewableForecast:
        # 날씨 예보 수집
        weather = await self.get_weather_forecast(horizon)

        forecasts = {}

        # 태양광 발전 예측
        solar = await self.forecast_solar(weather)
        forecasts['solar'] = solar

        # 풍력 발전 예측
        wind = await self.forecast_wind(weather)
        forecasts['wind'] = wind

        # 기타 재생 에너지
        other = await self.forecast_other_renewable()
        forecasts.update(other)

        return RenewableForecast(
            horizon=horizon,
            by_source=forecasts,
            total=self.sum_forecasts(forecasts),
            uncertainty=self.calculate_uncertainty(forecasts)
        )

    async def forecast_solar(
        self,
        weather: WeatherForecast
    ) -> SolarForecast:
        """태양광 발전량 예측"""
        solar_plants = await self.get_solar_installations()

        predictions = []
        for plant in solar_plants:
            # 일사량 계산
            irradiance = self.calculate_irradiance(
                location=plant.location,
                weather=weather,
                panel_angle=plant.tilt,
                panel_azimuth=plant.azimuth
            )

            # 발전량 계산
            generation = irradiance * plant.capacity * plant.efficiency

            # 구름, 온도 영향 보정
            generation *= self.apply_weather_corrections(
                weather, plant
            )

            predictions.append(PlantForecast(
                plant_id=plant.id,
                generation=generation
            ))

        return SolarForecast(plants=predictions)
```

### 2. Storage Agent

```python
class StorageAgent:
    """
    에너지 저장 장치 최적 운영
    """
    async def optimize_schedule(
        self,
        demand: DemandForecast,
        renewable: RenewableForecast,
        prices: PriceForecast
    ) -> StorageSchedule:
        storage_units = await self.get_storage_units()

        schedules = {}
        for unit in storage_units:
            # 최적화 문제 정의
            schedule = await self.optimize_unit(
                unit=unit,
                demand=demand,
                renewable=renewable,
                prices=prices
            )
            schedules[unit.id] = schedule

        return StorageSchedule(
            schedules=schedules,
            total_capacity=sum(u.capacity for u in storage_units),
            expected_savings=self.calculate_savings(schedules, prices)
        )

    async def optimize_unit(
        self,
        unit: StorageUnit,
        demand: DemandForecast,
        renewable: RenewableForecast,
        prices: PriceForecast
    ) -> UnitSchedule:
        """단일 저장 장치 스케줄 최적화"""
        # 시간별 결정 변수
        T = len(demand.predictions)

        # 최적화 모델
        model = cp_model.CpModel()

        # 변수: 각 시간대별 충전/방전량
        charge = [model.NewIntVar(0, unit.max_charge_rate, f'charge_{t}')
                  for t in range(T)]
        discharge = [model.NewIntVar(0, unit.max_discharge_rate, f'discharge_{t}')
                     for t in range(T)]
        soc = [model.NewIntVar(0, unit.capacity, f'soc_{t}')
               for t in range(T + 1)]

        # 초기 상태
        model.Add(soc[0] == unit.current_soc)

        # 상태 전이
        for t in range(T):
            model.Add(soc[t + 1] == soc[t] + charge[t] - discharge[t])

        # 동시 충방전 금지
        for t in range(T):
            is_charging = model.NewBoolVar(f'is_charging_{t}')
            model.Add(charge[t] > 0).OnlyEnforceIf(is_charging)
            model.Add(discharge[t] == 0).OnlyEnforceIf(is_charging)
            model.Add(discharge[t] > 0).OnlyEnforceIf(is_charging.Not())
            model.Add(charge[t] == 0).OnlyEnforceIf(is_charging.Not())

        # 목적 함수: 비용 최소화 + 피크 감소
        objective = []
        for t in range(T):
            # 충전 비용
            objective.append(charge[t] * prices.predictions[t])
            # 방전 수익
            objective.append(-discharge[t] * prices.predictions[t])
            # 피크 부하 감소 보너스
            if demand.predictions[t] > demand.peak_threshold:
                objective.append(-discharge[t] * 10)  # 피크 시 방전 보너스

        model.Minimize(sum(objective))

        # 풀이
        solver = cp_model.CpSolver()
        status = solver.Solve(model)

        if status == cp_model.OPTIMAL:
            return UnitSchedule(
                unit_id=unit.id,
                charge_schedule=[solver.Value(charge[t]) for t in range(T)],
                discharge_schedule=[solver.Value(discharge[t]) for t in range(T)],
                soc_schedule=[solver.Value(soc[t]) for t in range(T + 1)]
            )
        else:
            raise OptimizationError("저장 장치 스케줄 최적화 실패")
```

### 3. Building Agent

```python
class BuildingAgent:
    """
    건물 에너지 관리 시스템 (BEMS) 제어
    """
    def __init__(self, building: Building):
        self.building = building
        self.bms = BuildingManagementSystem(building.id)

    async def optimize_energy(
        self,
        forecast: DemandForecast,
        grid_signal: GridSignal
    ) -> BuildingOptimization:
        # 현재 건물 상태
        current_state = await self.bms.get_state()

        # 쾌적 범위 내 에너지 최적화
        optimization = await self.optimize_hvac(
            current_state=current_state,
            forecast=forecast,
            grid_signal=grid_signal
        )

        # 조명 최적화
        lighting = await self.optimize_lighting(
            occupancy=current_state.occupancy,
            daylight=await self.get_daylight_level()
        )

        # 수요 반응 참여
        if grid_signal.demand_response_active:
            dr_actions = await self.participate_demand_response(
                signal=grid_signal,
                flexibility=self.calculate_flexibility()
            )
            optimization.demand_response = dr_actions

        return BuildingOptimization(
            hvac=optimization,
            lighting=lighting,
            expected_savings=self.calculate_savings(optimization, lighting)
        )

    async def optimize_hvac(
        self,
        current_state: BuildingState,
        forecast: DemandForecast,
        grid_signal: GridSignal
    ) -> HVACOptimization:
        """HVAC 시스템 최적화"""
        zones = await self.bms.get_zones()

        zone_settings = {}
        for zone in zones:
            # 예측적 제어
            setting = await self.predictive_control(
                zone=zone,
                weather_forecast=forecast.weather,
                occupancy_forecast=forecast.occupancy.get(zone.id),
                grid_signal=grid_signal
            )
            zone_settings[zone.id] = setting

        # 사전 냉방/난방 (Pre-conditioning)
        if grid_signal.peak_warning:
            zone_settings = self.apply_precooling(zone_settings, forecast)

        return HVACOptimization(
            zone_settings=zone_settings,
            total_power=self.estimate_power(zone_settings),
            comfort_score=self.calculate_comfort(zone_settings)
        )

    async def participate_demand_response(
        self,
        signal: GridSignal,
        flexibility: FlexibilityProfile
    ) -> DemandResponseAction:
        """수요 반응 프로그램 참여"""
        # 제공 가능한 유연성
        available_reduction = self.calculate_available_reduction(
            flexibility,
            self.building.constraints
        )

        if available_reduction >= signal.requested_reduction:
            # 수요 감축 실행
            actions = self.generate_reduction_actions(
                target=signal.requested_reduction,
                flexibility=flexibility
            )

            await self.execute_actions(actions)

            return DemandResponseAction(
                participated=True,
                reduction_provided=signal.requested_reduction,
                actions=actions,
                incentive=self.calculate_incentive(
                    signal.requested_reduction,
                    signal.incentive_rate
                )
            )
        else:
            return DemandResponseAction(
                participated=False,
                reason="유연성 부족"
            )
```

### 4. Grid Agent

```python
class GridAgent:
    """
    배전망 최적화 및 안정성 관리
    """
    async def optimize_grid(
        self,
        demand: DemandForecast,
        generation: GenerationMix,
        storage: StorageSchedule
    ) -> GridOptimization:
        # 조류 계산
        power_flow = await self.calculate_power_flow(
            demand=demand,
            generation=generation
        )

        # 전압 안정성 확인
        voltage_issues = self.check_voltage_stability(power_flow)

        # 선로 용량 확인
        congestion = self.check_line_congestion(power_flow)

        # 문제 해결
        if voltage_issues or congestion:
            remedial_actions = await self.plan_remedial_actions(
                voltage_issues,
                congestion,
                storage=storage
            )
        else:
            remedial_actions = []

        # 손실 최소화
        loss_reduction = await self.optimize_losses(power_flow)

        return GridOptimization(
            power_flow=power_flow,
            voltage_profile=power_flow.voltages,
            line_loadings=power_flow.line_loadings,
            remedial_actions=remedial_actions,
            loss_reduction=loss_reduction
        )

    async def plan_remedial_actions(
        self,
        voltage_issues: List[VoltageIssue],
        congestion: List[CongestionIssue],
        storage: StorageSchedule
    ) -> List[RemedialAction]:
        """그리드 문제 해결 조치 계획"""
        actions = []

        for issue in voltage_issues:
            if issue.type == "undervoltage":
                # 무효전력 보상
                actions.append(RemedialAction(
                    type="reactive_compensation",
                    location=issue.bus,
                    amount=self.calculate_var_needed(issue)
                ))
            elif issue.type == "overvoltage":
                # 발전 억제 또는 저장
                if storage.can_absorb(issue.location):
                    actions.append(RemedialAction(
                        type="storage_charge",
                        storage_id=storage.nearest_unit(issue.location),
                        amount=issue.excess_power
                    ))

        for issue in congestion:
            # 재급전
            actions.append(RemedialAction(
                type="redispatch",
                from_gen=issue.contributing_generators[0],
                to_gen=self.find_alternative_gen(issue),
                amount=issue.overload_amount
            ))

        return actions

    async def monitor_stability(self) -> StabilityStatus:
        """실시간 안정성 모니터링"""
        # PMU 데이터 수집
        pmu_data = await self.scada.get_pmu_data()

        # 주파수 안정성
        frequency = np.mean([p.frequency for p in pmu_data])
        frequency_stable = 59.95 <= frequency <= 60.05

        # 전압 안정성
        voltages = [p.voltage_magnitude for p in pmu_data]
        voltage_stable = all(0.95 <= v <= 1.05 for v in voltages)

        # 각도 안정성
        angles = [p.voltage_angle for p in pmu_data]
        angle_differences = self.calculate_angle_differences(angles)
        angle_stable = all(diff < 30 for diff in angle_differences)

        return StabilityStatus(
            frequency=frequency,
            frequency_stable=frequency_stable,
            voltage_stable=voltage_stable,
            angle_stable=angle_stable,
            overall_stable=frequency_stable and voltage_stable and angle_stable
        )
```

## 기술 구현

### Three.js 에너지 흐름 시각화

```typescript
// EnergyFlowVisualization.vue
<template>
  <div class="energy-dashboard">
    <!-- 3D 에너지 흐름 뷰 -->
    <div ref="flowView" class="flow-view" />

    <!-- 에너지 믹스 패널 -->
    <div class="energy-mix-panel">
      <q-card>
        <q-card-section>
          <div class="text-h6">발전 믹스</div>
          <energy-pie-chart :data="generationMix" />
        </q-card-section>
      </q-card>
    </div>

    <!-- 실시간 수요-공급 -->
    <div class="supply-demand-panel">
      <q-card>
        <q-card-section>
          <div class="text-h6">수요-공급 균형</div>
          <supply-demand-chart
            :demand="currentDemand"
            :supply="currentSupply"
          />
        </q-card-section>
      </q-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import * as THREE from 'three'

const flowView = ref<HTMLDivElement>()
const generationMix = ref({})
const currentDemand = ref(0)
const currentSupply = ref(0)

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let energyFlows: Map<string, EnergyFlow> = new Map()

onMounted(() => {
  initScene()
  loadEnergyNetwork()
  connectToEnergyServer()
  animate()
})

function initScene() {
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a0a1a)

  camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000)
  camera.position.set(0, 100, 200)

  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(flowView.value!.clientWidth, flowView.value!.clientHeight)
  flowView.value!.appendChild(renderer.domElement)

  // 조명
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.3)
  scene.add(ambientLight)
}

async function loadEnergyNetwork() {
  const network = await fetch('/api/energy/network').then(r => r.json())

  // 발전소 노드
  network.generators.forEach((gen: Generator) => {
    const node = createGeneratorNode(gen)
    scene.add(node)
  })

  // 변전소 노드
  network.substations.forEach((sub: Substation) => {
    const node = createSubstationNode(sub)
    scene.add(node)
  })

  // 송전선
  network.lines.forEach((line: TransmissionLine) => {
    const flow = createEnergyFlow(line)
    energyFlows.set(line.id, flow)
    scene.add(flow.object)
  })
}

function createGeneratorNode(gen: Generator): THREE.Group {
  const group = new THREE.Group()

  // 발전소 유형별 색상
  const colors: { [key: string]: number } = {
    solar: 0xffff00,
    wind: 0x00ff00,
    nuclear: 0xff00ff,
    gas: 0xff8800,
    coal: 0x888888
  }

  // 메인 구체
  const geometry = new THREE.SphereGeometry(5, 16, 16)
  const material = new THREE.MeshPhongMaterial({
    color: colors[gen.type] || 0xffffff,
    emissive: colors[gen.type] || 0xffffff,
    emissiveIntensity: 0.3
  })

  const mesh = new THREE.Mesh(geometry, material)
  group.add(mesh)

  // 출력 표시 링
  const ringGeometry = new THREE.RingGeometry(6, 8, 32)
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: colors[gen.type],
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide
  })

  const ring = new THREE.Mesh(ringGeometry, ringMaterial)
  ring.rotation.x = -Math.PI / 2
  group.add(ring)

  group.position.set(gen.x, 0, gen.z)
  group.userData = { type: 'generator', data: gen }

  return group
}

function createEnergyFlow(line: TransmissionLine): EnergyFlow {
  // 송전선 경로
  const curve = new THREE.CatmullRomCurve3(
    line.path.map(p => new THREE.Vector3(p.x, p.y, p.z))
  )

  const geometry = new THREE.TubeGeometry(curve, 20, 0.5, 8, false)
  const material = new THREE.MeshBasicMaterial({
    color: 0x4444ff,
    transparent: true,
    opacity: 0.6
  })

  const tube = new THREE.Mesh(geometry, material)

  // 에너지 흐름 파티클
  const particles = createFlowParticles(curve, line.direction)

  const group = new THREE.Group()
  group.add(tube)
  group.add(particles)

  return {
    object: group,
    curve,
    particles,
    direction: line.direction,
    power: 0
  }
}

function createFlowParticles(
  curve: THREE.CatmullRomCurve3,
  direction: number
): THREE.Points {
  const particleCount = 50
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(particleCount * 3)

  for (let i = 0; i < particleCount; i++) {
    const t = i / particleCount
    const point = curve.getPoint(t)
    positions[i * 3] = point.x
    positions[i * 3 + 1] = point.y
    positions[i * 3 + 2] = point.z
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

  const material = new THREE.PointsMaterial({
    color: 0x00ffff,
    size: 2,
    transparent: true,
    opacity: 0.8
  })

  const points = new THREE.Points(geometry, material)
  points.userData = {
    curve,
    direction,
    offsets: Array.from({ length: particleCount }, (_, i) => i / particleCount)
  }

  return points
}

function connectToEnergyServer() {
  const ws = new WebSocket('ws://localhost:8000/ws/energy')

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data)

    switch (data.type) {
      case 'power_flow_update':
        updatePowerFlows(data.flows)
        break
      case 'generation_update':
        generationMix.value = data.generation
        break
      case 'demand_update':
        currentDemand.value = data.demand
        currentSupply.value = data.supply
        break
    }
  }
}

function updatePowerFlows(flows: PowerFlowData[]) {
  flows.forEach((flowData) => {
    const flow = energyFlows.get(flowData.lineId)
    if (flow) {
      flow.power = flowData.power
      flow.direction = flowData.direction

      // 흐름 색상 업데이트 (부하율에 따라)
      const loadRatio = flowData.power / flowData.capacity
      const tube = flow.object.children[0] as THREE.Mesh
      const material = tube.material as THREE.MeshBasicMaterial

      if (loadRatio < 0.5) {
        material.color.setHex(0x00ff00)  // 녹색 - 여유
      } else if (loadRatio < 0.8) {
        material.color.setHex(0xffff00)  // 노란색 - 보통
      } else {
        material.color.setHex(0xff0000)  // 빨간색 - 혼잡
      }
    }
  })
}

function animate() {
  requestAnimationFrame(animate)

  // 에너지 흐름 파티클 애니메이션
  energyFlows.forEach((flow) => {
    if (flow.power > 0) {
      animateFlowParticles(flow)
    }
  })

  renderer.render(scene, camera)
}

function animateFlowParticles(flow: EnergyFlow) {
  const particles = flow.particles
  const positions = particles.geometry.attributes.position.array as Float32Array
  const offsets = particles.userData.offsets as number[]

  const speed = (flow.power / 1000) * flow.direction * 0.01

  for (let i = 0; i < offsets.length; i++) {
    offsets[i] = (offsets[i] + speed + 1) % 1

    const point = flow.curve.getPoint(offsets[i])
    positions[i * 3] = point.x
    positions[i * 3 + 1] = point.y
    positions[i * 3 + 2] = point.z
  }

  particles.geometry.attributes.position.needsUpdate = true
}
</script>
```

## 모니터링

### 에너지 시스템 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("energy_optimization")

# 재생 에너지 비율
renewable_ratio = meter.create_gauge(
    "energy.renewable_ratio",
    description="재생 에너지 발전 비율 (%)"
)

# 피크 감축량
peak_reduction = meter.create_gauge(
    "energy.peak_reduction",
    description="피크 부하 감축량 (MW)"
)

# 에너지 비용
energy_cost = meter.create_counter(
    "energy.cost",
    description="에너지 비용",
    unit="won"
)

# 탄소 배출량
carbon_emission = meter.create_counter(
    "energy.carbon_emission",
    description="탄소 배출량",
    unit="kg"
)
```

## 확장 포인트

1. **전기차 통합**: V2G (Vehicle-to-Grid) 연동
2. **마이크로그리드**: 지역 에너지 자립 시스템
3. **P2P 거래**: 프로슈머 간 에너지 거래
4. **탄소 크레딧**: 탄소 배출권 관리 연동
