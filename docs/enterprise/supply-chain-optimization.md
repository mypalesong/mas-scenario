---
sidebar_position: 3
---

# 공급망 최적화 시스템

## 개요

실시간 수요 예측, 재고 관리, 물류 최적화를 수행하는 멀티 에이전트 공급망 관리 시스템입니다. 각 에이전트가 독립적으로 의사결정을 수행하면서 전체 공급망의 효율성을 극대화합니다.

## 사용자 스토리

### 시나리오: 수요 급증 대응

> **물류 담당자 이준호**는 특정 제품의 수요가 갑자기 급증하는 상황에 대응해야 합니다.

1. **Demand Agent**가 소셜 미디어, 검색 트렌드, 판매 데이터를 분석하여 수요 급증 예측
2. **Inventory Agent**가 현재 재고 수준과 안전 재고 비교
3. **Supplier Agent**가 공급업체별 리드타임과 가용 용량 확인
4. **Procurement Agent**가 최적 발주량과 발주처 결정
5. **Logistics Agent**가 배송 경로 최적화
6. **Risk Agent**가 공급 중단 리스크 평가 및 대안 마련
7. 담당자에게 종합 보고서와 함께 의사결정 요청 알림 발송

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Supply Chain Dashboard                            │
│                (Vue3 + Quasar + Three.js 시각화)                    │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌──────────────────┐  │
│  │ 재고 현황  │ │ 수요 예측  │ │ 물류 추적  │ │  리스크 맵       │  │
│  └────────────┘ └────────────┘ └────────────┘ └──────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                                │
                      FastAPI API Gateway
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                    LangGraph Orchestrator                            │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │              Agent Communication Bus (Redis Pub/Sub)           │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │ Demand  │   │Inventory│   │Supplier │   │Logistics│
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Procure- │   │  Risk   │   │ Price   │   │Analytics│
    │  ment   │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
         ┌────▼────┐       ┌───▼───┐       ┌─────▼─────┐
         │   ERP   │       │  WMS  │       │    TMS    │
         └─────────┘       └───────┘       └───────────┘

           Temporal (장기 실행 프로세스: 발주, 배송 추적)
```

## 에이전트 정의

### 1. Demand Agent

```python
class DemandAgent:
    """
    다양한 데이터 소스를 분석하여 수요를 예측
    """
    data_sources = [
        "sales_history",
        "social_media_trends",
        "search_volume",
        "weather_forecast",
        "competitor_activity",
        "economic_indicators"
    ]

    async def forecast(
        self,
        product_id: str,
        horizon_days: int = 30
    ) -> DemandForecast:
        # 다중 데이터 소스 수집
        features = await asyncio.gather(*[
            self.collect_feature(source, product_id)
            for source in self.data_sources
        ])

        # ML 모델 예측
        base_forecast = self.ml_model.predict(
            features=features,
            horizon=horizon_days
        )

        # LLM으로 이상 징후 분석
        anomaly_analysis = await self.llm.analyze(
            forecast=base_forecast,
            market_context=await self.get_market_context(),
            prompt="""
            예측 결과를 분석하고 다음을 판단하세요:
            1. 예측의 신뢰도
            2. 이상 급증/급감 가능성
            3. 추가 고려해야 할 외부 요인
            """
        )

        return DemandForecast(
            product_id=product_id,
            predictions=base_forecast,
            confidence=anomaly_analysis.confidence,
            risk_factors=anomaly_analysis.risk_factors
        )
```

### 2. Inventory Agent

```python
class InventoryAgent:
    """
    재고 수준 모니터링 및 최적 재고량 계산
    """
    async def analyze_inventory(
        self,
        product_id: str,
        demand_forecast: DemandForecast
    ) -> InventoryAnalysis:
        # 현재 재고 조회
        current = await self.wms_client.get_inventory(product_id)

        # 안전 재고 계산 (서비스 레벨 95%)
        safety_stock = self.calculate_safety_stock(
            demand_std=demand_forecast.std,
            lead_time=await self.get_avg_lead_time(product_id),
            service_level=0.95
        )

        # 재주문점 계산
        reorder_point = (
            demand_forecast.daily_avg * await self.get_avg_lead_time(product_id)
            + safety_stock
        )

        # 경제적 주문량 (EOQ) 계산
        eoq = self.calculate_eoq(
            annual_demand=demand_forecast.annual,
            ordering_cost=await self.get_ordering_cost(product_id),
            holding_cost=await self.get_holding_cost(product_id)
        )

        return InventoryAnalysis(
            current_stock=current.quantity,
            safety_stock=safety_stock,
            reorder_point=reorder_point,
            economic_order_quantity=eoq,
            days_of_supply=current.quantity / demand_forecast.daily_avg,
            needs_reorder=current.quantity <= reorder_point
        )
```

### 3. Supplier Agent

```python
class SupplierAgent:
    """
    공급업체 관리 및 성능 평가
    """
    async def evaluate_suppliers(
        self,
        product_id: str,
        required_quantity: int
    ) -> List[SupplierEvaluation]:
        suppliers = await self.get_suppliers(product_id)

        evaluations = []
        for supplier in suppliers:
            # 공급업체 성과 지표 수집
            metrics = await self.get_supplier_metrics(supplier.id)

            # 현재 가용 용량 확인
            capacity = await self.check_capacity(supplier.id, product_id)

            # LLM 기반 리스크 평가
            risk = await self.llm.evaluate(
                supplier_profile=supplier,
                historical_performance=metrics,
                current_conditions=await self.get_market_conditions(),
                prompt="공급업체의 납품 리스크를 0-1 스케일로 평가하세요"
            )

            score = self.calculate_score(
                price=metrics.avg_price,
                quality=metrics.quality_score,
                delivery=metrics.on_time_delivery_rate,
                risk=risk.score
            )

            evaluations.append(SupplierEvaluation(
                supplier=supplier,
                score=score,
                available_capacity=capacity,
                risk_level=risk.score,
                estimated_lead_time=metrics.avg_lead_time
            ))

        return sorted(evaluations, key=lambda x: x.score, reverse=True)
```

### 4. Logistics Agent

```python
class LogisticsAgent:
    """
    물류 경로 최적화 및 배송 추적
    """
    async def optimize_route(
        self,
        shipments: List[Shipment],
        constraints: RouteConstraints
    ) -> OptimizedRoute:
        # 목적지 클러스터링
        clusters = self.cluster_destinations(
            [s.destination for s in shipments]
        )

        # 각 클러스터에 대한 최적 경로 계산
        routes = []
        for cluster in clusters:
            route = await self.route_optimizer.optimize(
                origin=cluster.nearest_warehouse,
                destinations=cluster.destinations,
                vehicle_capacity=constraints.vehicle_capacity,
                time_windows=constraints.delivery_windows
            )
            routes.append(route)

        # 차량 할당 최적화
        assignments = self.assign_vehicles(
            routes=routes,
            available_vehicles=await self.get_available_vehicles()
        )

        return OptimizedRoute(
            routes=routes,
            vehicle_assignments=assignments,
            estimated_cost=sum(r.cost for r in routes),
            estimated_duration=max(r.duration for r in routes)
        )

    async def track_shipment(
        self,
        shipment_id: str
    ) -> ShipmentStatus:
        # IoT 센서 데이터 수집
        location = await self.iot_service.get_location(shipment_id)
        conditions = await self.iot_service.get_conditions(shipment_id)

        # ETA 예측
        eta = await self.predict_eta(
            current_location=location,
            destination=await self.get_destination(shipment_id),
            traffic_conditions=await self.get_traffic()
        )

        return ShipmentStatus(
            shipment_id=shipment_id,
            current_location=location,
            temperature=conditions.temperature,
            humidity=conditions.humidity,
            eta=eta,
            is_delayed=eta > await self.get_promised_delivery(shipment_id)
        )
```

### 5. Risk Agent

```python
class RiskAgent:
    """
    공급망 리스크 평가 및 완화 전략 수립
    """
    risk_categories = [
        "supplier_failure",
        "logistics_disruption",
        "demand_volatility",
        "quality_issue",
        "geopolitical",
        "natural_disaster"
    ]

    async def assess_risks(
        self,
        supply_chain_state: SupplyChainState
    ) -> RiskAssessment:
        risks = []

        for category in self.risk_categories:
            risk = await self.evaluate_category(
                category=category,
                state=supply_chain_state
            )
            if risk.probability > 0.1:  # 10% 이상 확률
                risks.append(risk)

        # 리스크 상관관계 분석
        correlations = self.analyze_correlations(risks)

        # 완화 전략 수립
        mitigation_strategies = await self.llm.generate(
            risks=risks,
            current_state=supply_chain_state,
            available_resources=await self.get_available_resources(),
            prompt="""
            각 리스크에 대한 완화 전략을 수립하세요:
            1. 예방 조치
            2. 대응 계획
            3. 예상 비용
            4. 구현 우선순위
            """
        )

        return RiskAssessment(
            risks=risks,
            correlations=correlations,
            overall_risk_score=self.calculate_overall_risk(risks),
            mitigation_strategies=mitigation_strategies
        )
```

## 워크플로우

### 자동 발주 워크플로우

```python
@workflow.defn
class AutoProcurementWorkflow:
    @workflow.run
    async def run(self, trigger: ProcurementTrigger):
        # 1. 수요 예측
        demand = await workflow.execute_activity(
            forecast_demand,
            trigger.product_id,
            start_to_close_timeout=timedelta(minutes=5)
        )

        # 2. 재고 분석
        inventory = await workflow.execute_activity(
            analyze_inventory,
            trigger.product_id,
            demand,
            start_to_close_timeout=timedelta(seconds=30)
        )

        if not inventory.needs_reorder:
            return ProcurementResult(action="none", reason="재고 충분")

        # 3. 공급업체 평가
        suppliers = await workflow.execute_activity(
            evaluate_suppliers,
            trigger.product_id,
            inventory.economic_order_quantity,
            start_to_close_timeout=timedelta(minutes=2)
        )

        # 4. 리스크 평가
        risks = await workflow.execute_activity(
            assess_procurement_risks,
            suppliers,
            start_to_close_timeout=timedelta(minutes=1)
        )

        # 5. 발주 결정
        if risks.overall_risk_score < 0.3:
            # 자동 발주
            order = await workflow.execute_activity(
                create_purchase_order,
                suppliers[0],  # 최고 점수 공급업체
                inventory.economic_order_quantity,
                start_to_close_timeout=timedelta(minutes=1)
            )

            # 6. 배송 추적 워크플로우 시작
            await workflow.execute_child_workflow(
                ShipmentTrackingWorkflow.run,
                order.id,
                id=f"tracking-{order.id}"
            )

            return ProcurementResult(
                action="ordered",
                order_id=order.id,
                supplier=suppliers[0].supplier.name
            )
        else:
            # 수동 승인 요청
            await workflow.execute_activity(
                request_manual_approval,
                suppliers,
                risks,
                start_to_close_timeout=timedelta(minutes=1)
            )

            approved = await workflow.wait_for_signal(
                "procurement_approval",
                timeout=timedelta(days=1)
            )

            if approved:
                return await self.process_approved_order(approved)
            else:
                return ProcurementResult(
                    action="rejected",
                    reason="수동 검토에서 거부됨"
                )
```

## 기술 구현

### Three.js 공급망 시각화

```typescript
// SupplyChainVisualization.vue
<template>
  <div ref="container" class="supply-chain-3d"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'

const container = ref<HTMLDivElement>()
let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let controls: OrbitControls

const nodes = ref<Map<string, THREE.Mesh>>(new Map())
const connections = ref<THREE.Line[]>([])

onMounted(() => {
  initScene()
  loadSupplyChainData()
  animate()
})

function initScene() {
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x1a1a2e)

  camera = new THREE.PerspectiveCamera(
    75,
    container.value!.clientWidth / container.value!.clientHeight,
    0.1,
    1000
  )
  camera.position.set(0, 50, 100)

  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(container.value!.clientWidth, container.value!.clientHeight)
  container.value!.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)

  // 조명
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
  scene.add(ambientLight)

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(50, 50, 50)
  scene.add(directionalLight)
}

async function loadSupplyChainData() {
  const response = await fetch('/api/supply-chain/topology')
  const data = await response.json()

  // 노드 생성 (공장, 창고, 소매점)
  data.nodes.forEach((node: SupplyChainNode) => {
    const geometry = getGeometryByType(node.type)
    const material = new THREE.MeshPhongMaterial({
      color: getColorByStatus(node.status)
    })

    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(node.x, node.y, node.z)
    mesh.userData = node

    scene.add(mesh)
    nodes.value.set(node.id, mesh)

    // 라벨 추가
    addLabel(mesh, node.name)
  })

  // 연결선 생성 (물류 흐름)
  data.connections.forEach((conn: Connection) => {
    const from = nodes.value.get(conn.from)!.position
    const to = nodes.value.get(conn.to)!.position

    const curve = new THREE.QuadraticBezierCurve3(
      from,
      new THREE.Vector3(
        (from.x + to.x) / 2,
        Math.max(from.y, to.y) + 10,
        (from.z + to.z) / 2
      ),
      to
    )

    const points = curve.getPoints(50)
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({
      color: getFlowColor(conn.volume),
      opacity: 0.7,
      transparent: true
    })

    const line = new THREE.Line(geometry, material)
    scene.add(line)
    connections.value.push(line)
  })
}

function getGeometryByType(type: string): THREE.BufferGeometry {
  switch (type) {
    case 'factory':
      return new THREE.BoxGeometry(5, 8, 5)
    case 'warehouse':
      return new THREE.CylinderGeometry(3, 3, 6, 8)
    case 'retail':
      return new THREE.SphereGeometry(2, 16, 16)
    default:
      return new THREE.BoxGeometry(3, 3, 3)
  }
}

// 실시간 업데이트
const ws = new WebSocket('ws://localhost:8000/ws/supply-chain/updates')
ws.onmessage = (event) => {
  const update = JSON.parse(event.data)

  if (update.type === 'inventory_update') {
    const node = nodes.value.get(update.node_id)
    if (node) {
      // 재고 수준에 따라 색상 변경
      const material = node.material as THREE.MeshPhongMaterial
      material.color.setHex(getColorByInventoryLevel(update.level))
    }
  }

  if (update.type === 'shipment_update') {
    animateShipment(update.from, update.to, update.progress)
  }
}

function animate() {
  requestAnimationFrame(animate)
  controls.update()
  renderer.render(scene, camera)
}
</script>
```

### 실시간 대시보드

```vue
<template>
  <q-page class="dashboard">
    <div class="row q-gutter-md">
      <!-- KPI 카드 -->
      <q-card v-for="kpi in kpis" :key="kpi.name" class="col-3">
        <q-card-section>
          <div class="text-h6">{{ kpi.name }}</div>
          <div class="text-h3" :class="kpi.trend > 0 ? 'text-positive' : 'text-negative'">
            {{ kpi.value }}
            <q-icon :name="kpi.trend > 0 ? 'trending_up' : 'trending_down'" />
          </div>
        </q-card-section>
      </q-card>
    </div>

    <!-- 3D 시각화 -->
    <supply-chain-visualization class="q-mt-md" style="height: 400px;" />

    <!-- 리스크 알림 -->
    <q-list class="q-mt-md">
      <q-item v-for="risk in activeRisks" :key="risk.id">
        <q-item-section avatar>
          <q-avatar :color="getRiskColor(risk.level)" text-color="white">
            <q-icon name="warning" />
          </q-avatar>
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ risk.title }}</q-item-label>
          <q-item-label caption>{{ risk.description }}</q-item-label>
        </q-item-section>
        <q-item-section side>
          <q-btn flat label="대응" @click="respondToRisk(risk)" />
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>
```

## 모니터링

### 공급망 KPI 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("supply_chain")

# 재고 회전율
inventory_turnover = meter.create_gauge(
    "supply_chain.inventory_turnover",
    description="재고 회전율"
)

# 주문 이행률
order_fulfillment_rate = meter.create_gauge(
    "supply_chain.order_fulfillment_rate",
    description="주문 이행률 (%)"
)

# 공급업체 리드타임
supplier_lead_time = meter.create_histogram(
    "supply_chain.supplier_lead_time",
    description="공급업체 리드타임 (일)",
    unit="days"
)

# 물류 비용
logistics_cost = meter.create_counter(
    "supply_chain.logistics_cost",
    description="물류 비용",
    unit="krw"
)
```

## 확장 포인트

1. **블록체인 통합**: 공급망 투명성을 위한 분산 원장
2. **탄소 발자국 추적**: 지속가능성 지표 모니터링
3. **자동 협상 에이전트**: 가격/조건 협상 자동화
4. **예측적 유지보수**: 물류 장비 고장 예측
