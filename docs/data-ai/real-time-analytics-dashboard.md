---
sidebar_position: 1
---

# 실시간 분석 대시보드

## 개요

스트리밍 데이터를 실시간으로 분석하고, 자연어 쿼리를 지원하며, 이상 탐지 및 예측 분석을 제공하는 멀티 에이전트 분석 플랫폼입니다.

## 사용자 스토리

### 시나리오: 자연어 기반 실시간 분석

> **마케팅 분석가 김수진**이 "지난 1시간 동안 가장 많이 팔린 상품 TOP 10과 이상 징후가 있는 카테고리를 보여줘"라고 질문합니다.

1. **NL Query Agent**가 자연어를 SQL/분석 쿼리로 변환
2. **Stream Processor Agent**가 실시간 데이터 스트림에서 집계 수행
3. **Anomaly Agent**가 각 카테고리의 이상 패턴 탐지
4. **Visualization Agent**가 최적의 차트 유형 결정 및 생성
5. **Insight Agent**가 데이터에서 인사이트 도출 및 설명 생성
6. 결과가 Three.js 기반 인터랙티브 대시보드에 표시

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Analytics Dashboard                              │
│                   (Vue3 + Quasar + Three.js)                        │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Natural Lang │ │   Real-time    │ │     3D Data               │ │
│  │   Query Box  │ │    Charts      │ │   Visualization           │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    WebSocket / Server-Sent Events
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                      FastAPI Analytics API                           │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │                    Query Cache (Redis)                         │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    LangGraph Analytics Orchestrator
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │           │               │               │           │
┌───▼───┐ ┌────▼────┐ ┌────────▼────────┐ ┌────▼────┐ ┌────▼────┐
│  NL   │ │ Stream  │ │    Anomaly      │ │  Viz    │ │ Insight │
│ Query │ │Processor│ │     Agent       │ │  Agent  │ │  Agent  │
└───────┘ └─────────┘ └─────────────────┘ └─────────┘ └─────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
         ┌────▼────┐       ┌───▼───┐       ┌─────▼─────┐
         │  Kafka  │       │ClickH │       │TimescaleDB│
         │ Streams │       │ouse   │       │           │
         └─────────┘       └───────┘       └───────────┘
```

## 에이전트 정의

### 1. NL Query Agent

```python
class NLQueryAgent:
    """
    자연어 질의를 분석 쿼리로 변환
    """
    def __init__(self):
        self.schema_cache = SchemaCache()
        self.query_history = QueryHistory()

    async def parse(self, natural_query: str) -> AnalyticsQuery:
        # 스키마 정보 로드
        schema = await self.schema_cache.get_relevant_tables(natural_query)

        # 유사 과거 쿼리 검색
        similar_queries = await self.query_history.find_similar(
            natural_query, top_k=3
        )

        # LLM으로 쿼리 생성
        parsed = await self.llm.parse(
            query=natural_query,
            schema=schema,
            examples=similar_queries,
            prompt="""
            자연어 질의를 분석하고 다음을 생성하세요:

            1. 쿼리 의도 (intent)
            2. 필요한 메트릭/차원
            3. 시간 범위
            4. 필터 조건
            5. 집계 방식
            6. SQL 쿼리 (해당하는 경우)
            7. 스트림 처리 쿼리 (실시간의 경우)

            스키마: {schema}
            유사 예시: {examples}
            """
        )

        return AnalyticsQuery(
            original=natural_query,
            intent=parsed.intent,
            metrics=parsed.metrics,
            dimensions=parsed.dimensions,
            time_range=parsed.time_range,
            filters=parsed.filters,
            aggregation=parsed.aggregation,
            sql=parsed.sql,
            stream_query=parsed.stream_query,
            requires_realtime=self.needs_realtime(parsed.time_range)
        )

    def needs_realtime(self, time_range: TimeRange) -> bool:
        if time_range.end is None or time_range.end >= datetime.now():
            return True
        return (datetime.now() - time_range.end).total_seconds() < 300
```

### 2. Stream Processor Agent

```python
class StreamProcessorAgent:
    """
    실시간 데이터 스트림 처리 및 집계
    """
    def __init__(self):
        self.kafka_consumer = KafkaConsumer()
        self.aggregation_state = {}

    async def process(
        self,
        query: AnalyticsQuery
    ) -> AsyncGenerator[StreamResult, None]:
        # Kafka Streams 토폴로지 동적 생성
        topology = self.build_topology(query)

        # 윈도우 집계 설정
        window = self.create_window(
            type=query.aggregation.window_type,  # tumbling, sliding, session
            size=query.aggregation.window_size
        )

        async for message in self.kafka_consumer.subscribe(query.topics):
            # 필터 적용
            if not self.apply_filters(message, query.filters):
                continue

            # 집계
            key = self.extract_key(message, query.dimensions)
            self.update_aggregation(key, message, query.aggregation)

            # 윈도우 완료 시 결과 방출
            if window.is_complete():
                result = self.get_window_result(window)
                yield StreamResult(
                    window_start=window.start,
                    window_end=window.end,
                    data=result,
                    is_complete=True
                )
                window.advance()
            else:
                # 중간 결과 (Progressive results)
                yield StreamResult(
                    window_start=window.start,
                    window_end=datetime.now(),
                    data=self.get_current_aggregation(),
                    is_complete=False
                )

    def build_topology(self, query: AnalyticsQuery) -> KafkaTopology:
        builder = TopologyBuilder()

        # 소스 설정
        builder.add_source(
            "source",
            topics=query.topics,
            deserializer=JsonDeserializer()
        )

        # 변환 노드 추가
        builder.add_processor(
            "filter",
            parent="source",
            processor=FilterProcessor(query.filters)
        )

        builder.add_processor(
            "aggregate",
            parent="filter",
            processor=AggregationProcessor(query.aggregation)
        )

        return builder.build()
```

### 3. Anomaly Agent

```python
class AnomalyAgent:
    """
    실시간 이상 탐지
    """
    def __init__(self):
        self.models = {
            "statistical": StatisticalAnomalyDetector(),
            "ml": MLAnomalyDetector(),
            "rule": RuleBasedAnomalyDetector()
        }

    async def detect(
        self,
        data: StreamResult,
        context: AnalyticsQuery
    ) -> List[Anomaly]:
        anomalies = []

        for metric in context.metrics:
            values = self.extract_metric_values(data, metric)

            # 다중 탐지 방법 적용
            for detector_name, detector in self.models.items():
                detected = await detector.detect(
                    values=values,
                    metric=metric,
                    historical_baseline=await self.get_baseline(metric)
                )

                if detected:
                    anomalies.append(Anomaly(
                        metric=metric,
                        detector=detector_name,
                        severity=detected.severity,
                        value=detected.value,
                        expected_range=detected.expected_range,
                        description=await self.describe_anomaly(detected)
                    ))

        # LLM으로 이상 패턴 종합 분석
        if anomalies:
            pattern_analysis = await self.llm.analyze(
                anomalies=anomalies,
                data=data,
                prompt="""
                발견된 이상 징후들을 분석하세요:
                1. 이상 징후들 간의 상관관계
                2. 가능한 원인
                3. 비즈니스 영향
                4. 권장 조치
                """
            )
            for anomaly in anomalies:
                anomaly.pattern_analysis = pattern_analysis

        return anomalies
```

### 4. Visualization Agent

```python
class VisualizationAgent:
    """
    데이터에 최적화된 시각화 생성
    """
    chart_recommendations = {
        ("timeseries", "single_metric"): "line_chart",
        ("timeseries", "multi_metric"): "multi_line_chart",
        ("comparison", "categories"): "bar_chart",
        ("distribution", "single"): "histogram",
        ("relationship", "two_metrics"): "scatter_plot",
        ("composition", "parts"): "pie_chart",
        ("geographic", "locations"): "map",
        ("flow", "source_target"): "sankey",
        ("hierarchy", "tree"): "treemap"
    }

    async def generate(
        self,
        data: StreamResult,
        query: AnalyticsQuery,
        anomalies: List[Anomaly]
    ) -> Visualization:
        # 데이터 특성 분석
        data_profile = self.analyze_data(data, query)

        # 최적 차트 유형 결정
        chart_type = self.recommend_chart(data_profile, query.intent)

        # 차트 설정 생성
        config = await self.generate_config(
            chart_type=chart_type,
            data=data,
            query=query,
            anomalies=anomalies
        )

        # 3D 시각화 여부 결정
        if self.should_use_3d(data_profile, query):
            config = self.convert_to_3d(config)

        return Visualization(
            type=chart_type,
            config=config,
            data=self.transform_for_chart(data, chart_type),
            anomaly_highlights=self.create_anomaly_highlights(anomalies),
            interactions=self.generate_interactions(chart_type)
        )

    async def generate_config(
        self,
        chart_type: str,
        data: StreamResult,
        query: AnalyticsQuery,
        anomalies: List[Anomaly]
    ) -> ChartConfig:
        # LLM으로 차트 제목, 라벨 등 생성
        labels = await self.llm.generate(
            query=query.original,
            data_summary=self.summarize_data(data),
            prompt="""
            차트에 사용할 텍스트를 생성하세요:
            1. 차트 제목 (명확하고 간결하게)
            2. X축 레이블
            3. Y축 레이블
            4. 범례 설명
            5. 부제목 (인사이트 요약)
            """
        )

        return ChartConfig(
            type=chart_type,
            title=labels.title,
            subtitle=labels.subtitle,
            xAxis=AxisConfig(
                label=labels.x_label,
                type=self.infer_axis_type(data, "x")
            ),
            yAxis=AxisConfig(
                label=labels.y_label,
                type=self.infer_axis_type(data, "y")
            ),
            legend=LegendConfig(
                show=True,
                position="right"
            ),
            tooltip=TooltipConfig(
                formatter=self.create_tooltip_formatter(query)
            ),
            animation=AnimationConfig(
                enabled=True,
                duration=300
            )
        )
```

### 5. Insight Agent

```python
class InsightAgent:
    """
    데이터에서 인사이트 도출 및 설명
    """
    async def generate_insights(
        self,
        data: StreamResult,
        query: AnalyticsQuery,
        anomalies: List[Anomaly]
    ) -> List[Insight]:
        insights = []

        # 통계적 인사이트
        stats_insights = self.extract_statistical_insights(data)
        insights.extend(stats_insights)

        # 트렌드 분석
        if query.time_range:
            trend_insights = await self.analyze_trends(data, query.time_range)
            insights.extend(trend_insights)

        # 비교 인사이트
        if query.dimensions:
            comparison_insights = self.generate_comparisons(data, query.dimensions)
            insights.extend(comparison_insights)

        # LLM 기반 종합 인사이트
        narrative = await self.llm.generate(
            data_summary=self.summarize_data(data),
            query=query.original,
            statistical_insights=stats_insights,
            anomalies=anomalies,
            prompt="""
            데이터 분석 결과를 바탕으로 비즈니스 인사이트를 제공하세요:

            1. 핵심 발견사항 (2-3개)
            2. 각 발견사항의 비즈니스 의미
            3. 추가 분석 제안
            4. 권장 액션

            비전문가도 이해할 수 있는 언어로 작성하세요.
            """
        )

        insights.append(Insight(
            type="narrative",
            title="종합 분석",
            content=narrative,
            priority=1
        ))

        return sorted(insights, key=lambda x: x.priority)
```

## 기술 구현

### Vue3 + Three.js 3D 데이터 시각화

```typescript
// DataVisualization3D.vue
<template>
  <div class="visualization-container">
    <!-- 자연어 쿼리 입력 -->
    <q-input
      v-model="query"
      @keyup.enter="executeQuery"
      placeholder="질문을 입력하세요 (예: 지난 1시간 동안 가장 많이 팔린 상품)"
      filled
      class="query-input"
    >
      <template v-slot:prepend>
        <q-icon name="search" />
      </template>
      <template v-slot:append>
        <q-btn round flat icon="mic" @click="startVoiceInput" />
      </template>
    </q-input>

    <!-- 로딩/스트리밍 상태 -->
    <q-linear-progress
      v-if="isStreaming"
      indeterminate
      color="primary"
      class="q-my-sm"
    />

    <!-- 3D 시각화 캔버스 -->
    <div ref="threeContainer" class="three-container" />

    <!-- 인사이트 패널 -->
    <q-slide-transition>
      <div v-if="insights.length" class="insights-panel">
        <q-card v-for="insight in insights" :key="insight.id">
          <q-card-section>
            <div class="text-h6">{{ insight.title }}</div>
            <p>{{ insight.content }}</p>
          </q-card-section>
        </q-card>
      </div>
    </q-slide-transition>

    <!-- 이상 탐지 알림 -->
    <q-banner
      v-for="anomaly in anomalies"
      :key="anomaly.id"
      class="anomaly-banner"
      :class="anomaly.severity"
    >
      <template v-slot:avatar>
        <q-icon name="warning" color="warning" />
      </template>
      {{ anomaly.description }}
    </q-banner>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer'

const threeContainer = ref<HTMLDivElement>()
const query = ref('')
const isStreaming = ref(false)
const insights = ref<Insight[]>([])
const anomalies = ref<Anomaly[]>([])

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let labelRenderer: CSS2DRenderer
let dataPoints: THREE.Group
let ws: WebSocket

onMounted(() => {
  initThreeScene()
  connectWebSocket()
})

function initThreeScene() {
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0d1117)

  camera = new THREE.PerspectiveCamera(
    60,
    threeContainer.value!.clientWidth / threeContainer.value!.clientHeight,
    0.1,
    1000
  )
  camera.position.set(50, 50, 50)

  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(threeContainer.value!.clientWidth, threeContainer.value!.clientHeight)
  threeContainer.value!.appendChild(renderer.domElement)

  // CSS2D 렌더러 (라벨용)
  labelRenderer = new CSS2DRenderer()
  labelRenderer.setSize(threeContainer.value!.clientWidth, threeContainer.value!.clientHeight)
  labelRenderer.domElement.style.position = 'absolute'
  labelRenderer.domElement.style.top = '0'
  labelRenderer.domElement.style.pointerEvents = 'none'
  threeContainer.value!.appendChild(labelRenderer.domElement)

  // 조명
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.4)
  scene.add(ambientLight)

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(50, 100, 50)
  scene.add(directionalLight)

  // 컨트롤
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true

  // 그리드
  const gridHelper = new THREE.GridHelper(100, 20, 0x444444, 0x222222)
  scene.add(gridHelper)

  // 데이터 포인트 그룹
  dataPoints = new THREE.Group()
  scene.add(dataPoints)

  animate()
}

function connectWebSocket() {
  ws = new WebSocket('ws://localhost:8000/ws/analytics')

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data)

    switch (data.type) {
      case 'stream_result':
        updateVisualization(data.result)
        break
      case 'anomaly':
        handleAnomaly(data.anomaly)
        break
      case 'insight':
        insights.value.push(data.insight)
        break
    }
  }
}

async function executeQuery() {
  isStreaming.value = true
  insights.value = []
  anomalies.value = []
  clearVisualization()

  ws.send(JSON.stringify({
    type: 'query',
    query: query.value
  }))
}

function updateVisualization(result: StreamResult) {
  const { visualization, data } = result

  // 차트 유형에 따른 3D 렌더링
  switch (visualization.type) {
    case 'bar_chart':
      render3DBarChart(data)
      break
    case 'line_chart':
      render3DLineChart(data)
      break
    case 'scatter_plot':
      render3DScatterPlot(data)
      break
    case 'pie_chart':
      render3DPieChart(data)
      break
  }
}

function render3DBarChart(data: ChartData) {
  const barWidth = 3
  const gap = 2
  let xOffset = -(data.labels.length * (barWidth + gap)) / 2

  data.datasets.forEach((dataset, datasetIndex) => {
    dataset.data.forEach((value, index) => {
      // 기존 바 찾기
      const existingBar = dataPoints.getObjectByName(`bar-${datasetIndex}-${index}`)

      if (existingBar) {
        // 애니메이션으로 높이 업데이트
        animateBarHeight(existingBar as THREE.Mesh, value)
      } else {
        // 새 바 생성
        const geometry = new THREE.BoxGeometry(barWidth, value, barWidth)
        const material = new THREE.MeshPhongMaterial({
          color: dataset.color,
          transparent: true,
          opacity: 0.8
        })

        const bar = new THREE.Mesh(geometry, material)
        bar.name = `bar-${datasetIndex}-${index}`
        bar.position.set(
          xOffset + index * (barWidth + gap),
          value / 2,
          datasetIndex * (barWidth + gap)
        )

        // 라벨 추가
        const label = createLabel(data.labels[index])
        label.position.set(0, -2, 0)
        bar.add(label)

        // 값 라벨
        const valueLabel = createLabel(formatValue(value))
        valueLabel.position.set(0, value / 2 + 1, 0)
        bar.add(valueLabel)

        dataPoints.add(bar)

        // 등장 애니메이션
        bar.scale.y = 0
        animateScale(bar, 'y', 1)
      }
    })
  })
}

function animateBarHeight(bar: THREE.Mesh, targetHeight: number) {
  const currentHeight = bar.geometry.parameters.height

  new TWEEN.Tween({ height: currentHeight })
    .to({ height: targetHeight }, 500)
    .easing(TWEEN.Easing.Quadratic.Out)
    .onUpdate(({ height }) => {
      bar.geometry.dispose()
      bar.geometry = new THREE.BoxGeometry(3, height, 3)
      bar.position.y = height / 2
    })
    .start()
}

function handleAnomaly(anomaly: Anomaly) {
  anomalies.value.push(anomaly)

  // 해당 데이터 포인트 하이라이트
  const targetObject = dataPoints.getObjectByName(anomaly.targetId)
  if (targetObject) {
    highlightObject(targetObject, anomaly.severity)
  }
}

function highlightObject(object: THREE.Object3D, severity: string) {
  const mesh = object as THREE.Mesh
  const originalColor = (mesh.material as THREE.MeshPhongMaterial).color.clone()

  // 펄스 애니메이션
  const pulseColor = severity === 'critical' ? 0xff0000 : 0xffaa00

  const pulse = () => {
    new TWEEN.Tween({ t: 0 })
      .to({ t: 1 }, 500)
      .easing(TWEEN.Easing.Sinusoidal.InOut)
      .onUpdate(({ t }) => {
        const material = mesh.material as THREE.MeshPhongMaterial
        material.color.lerpColors(originalColor, new THREE.Color(pulseColor), t)
      })
      .onComplete(() => {
        new TWEEN.Tween({ t: 1 })
          .to({ t: 0 }, 500)
          .easing(TWEEN.Easing.Sinusoidal.InOut)
          .onUpdate(({ t }) => {
            const material = mesh.material as THREE.MeshPhongMaterial
            material.color.lerpColors(originalColor, new THREE.Color(pulseColor), t)
          })
          .onComplete(pulse)
          .start()
      })
      .start()
  }

  pulse()
}

function animate() {
  requestAnimationFrame(animate)
  TWEEN.update()
  renderer.render(scene, camera)
  labelRenderer.render(scene, camera)
}
</script>

<style scoped>
.visualization-container {
  position: relative;
  width: 100%;
  height: 100vh;
}

.query-input {
  position: absolute;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  width: 60%;
  z-index: 100;
}

.three-container {
  width: 100%;
  height: 100%;
}

.insights-panel {
  position: absolute;
  right: 20px;
  top: 100px;
  width: 300px;
  max-height: 60%;
  overflow-y: auto;
}

.anomaly-banner {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
}
</style>
```

## 모니터링

### 분석 성능 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("analytics")

# 쿼리 처리 시간
query_latency = meter.create_histogram(
    "analytics.query_latency",
    description="쿼리 처리 시간",
    unit="ms"
)

# 스트림 처리량
stream_throughput = meter.create_counter(
    "analytics.stream_throughput",
    description="초당 처리 이벤트 수"
)

# 이상 탐지 정확도
anomaly_precision = meter.create_gauge(
    "analytics.anomaly_precision",
    description="이상 탐지 정밀도"
)
```

## 확장 포인트

1. **자동 대시보드 생성**: 데이터 특성에 따른 대시보드 자동 구성
2. **협업 분석**: 실시간 다중 사용자 협업 지원
3. **예측 분석**: 미래 트렌드 예측 및 시뮬레이션
4. **음성 쿼리**: 음성 인식 기반 자연어 쿼리
