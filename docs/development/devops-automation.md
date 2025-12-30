---
sidebar_position: 3
---

# DevOps 자동화 시스템

## 개요

인프라 프로비저닝, 배포, 모니터링, 인시던트 대응을 자동화하는 멀티 에이전트 DevOps 플랫폼입니다.

## 사용자 스토리

### 시나리오: 자동 스케일링 및 장애 대응

> **SRE 팀**은 트래픽 급증 시 자동으로 스케일링하고, 장애 발생 시 자동 복구하는 시스템이 필요합니다.

1. **Monitor Agent**가 메트릭 이상 감지 (CPU 80% 초과, 응답 시간 증가)
2. **Analyzer Agent**가 근본 원인 분석 (트래픽 급증 vs 코드 문제)
3. **Scaler Agent**가 자동 스케일아웃 결정 및 실행
4. **Deploy Agent**가 필요시 롤백 또는 카나리 배포 조정
5. **Notifier Agent**가 관련 팀에 알림 및 상황 브리핑
6. **Runbook Agent**가 표준 대응 절차 실행
7. 상황 종료 후 **PostMortem Agent**가 사후 분석 보고서 생성

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                    DevOps Control Plane                              │
│                  (Vue3 + Quasar Dashboard)                          │
│  ┌──────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────────┐  │
│  │   Topology   │ │   Alerts   │ │  Deploy    │ │    Metrics     │  │
│  │     View     │ │   Panel    │ │   Status   │ │   Dashboard    │  │
│  └──────────────┘ └────────────┘ └────────────┘ └────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                                │
                     FastAPI Control API
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                    LangGraph DevOps Orchestrator                     │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │              Event Bus (Kafka / Redis Streams)                 │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │ Monitor │   │Analyzer │   │ Scaler  │   │ Deploy  │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Notifier │   │ Runbook │   │Security │   │PostMortem│
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └──────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │Kubernetes│            │Terraform │            │  CI/CD  │
   │   API    │            │          │            │Pipeline │
   └──────────┘            └──────────┘            └─────────┘
```

## 에이전트 정의

### 1. Monitor Agent

```python
class MonitorAgent:
    """
    실시간 메트릭 수집 및 이상 탐지
    """
    def __init__(self):
        self.prometheus_client = PrometheusClient()
        self.anomaly_detector = AnomalyDetector()

    async def watch(self) -> AsyncGenerator[Alert, None]:
        while True:
            # 메트릭 수집
            metrics = await self.prometheus_client.query_range(
                queries=self.metric_queries,
                start=datetime.now() - timedelta(minutes=5),
                end=datetime.now()
            )

            for metric_name, values in metrics.items():
                # 이상 탐지
                anomaly = self.anomaly_detector.detect(
                    metric_name,
                    values,
                    self.thresholds[metric_name]
                )

                if anomaly.is_detected:
                    yield Alert(
                        metric=metric_name,
                        severity=anomaly.severity,
                        current_value=anomaly.current_value,
                        threshold=anomaly.threshold,
                        trend=anomaly.trend,
                        affected_services=await self.identify_affected_services(
                            metric_name
                        )
                    )

            await asyncio.sleep(30)  # 30초 간격 모니터링

    metric_queries = {
        "cpu_usage": 'avg(rate(container_cpu_usage_seconds_total[5m])) by (pod)',
        "memory_usage": 'avg(container_memory_working_set_bytes) by (pod)',
        "request_latency": 'histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))',
        "error_rate": 'sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))',
        "pod_restarts": 'increase(kube_pod_container_status_restarts_total[1h])'
    }
```

### 2. Analyzer Agent

```python
class AnalyzerAgent:
    """
    근본 원인 분석 (Root Cause Analysis)
    """
    async def analyze(self, alert: Alert) -> RootCauseAnalysis:
        # 관련 메트릭 수집
        correlated_metrics = await self.gather_correlated_metrics(alert)

        # 최근 변경사항 조회
        recent_changes = await self.get_recent_changes(
            alert.affected_services
        )

        # 로그 분석
        logs = await self.analyze_logs(
            services=alert.affected_services,
            time_range=timedelta(minutes=15)
        )

        # 트레이스 분석
        traces = await self.analyze_traces(
            services=alert.affected_services,
            time_range=timedelta(minutes=15)
        )

        # LLM 기반 종합 분석
        analysis = await self.llm.analyze(
            alert=alert,
            metrics=correlated_metrics,
            recent_changes=recent_changes,
            logs=logs,
            traces=traces,
            prompt="""
            주어진 정보를 바탕으로 장애 원인을 분석하세요:

            1. 가장 가능성 높은 원인 (확률과 함께)
            2. 근거 (메트릭, 로그, 변경사항 참조)
            3. 영향 범위
            4. 권장 조치

            가능한 원인 카테고리:
            - 트래픽 급증
            - 최근 배포 관련 문제
            - 외부 의존성 장애
            - 리소스 부족
            - 코드 버그
            - 설정 오류
            """
        )

        return RootCauseAnalysis(
            alert=alert,
            probable_causes=analysis.causes,
            evidence=analysis.evidence,
            impact_scope=analysis.impact_scope,
            recommended_actions=analysis.recommended_actions,
            confidence=analysis.confidence
        )

    async def gather_correlated_metrics(
        self,
        alert: Alert
    ) -> Dict[str, List[MetricPoint]]:
        # 상관관계 있는 메트릭 자동 식별
        correlations = self.correlation_matrix[alert.metric]

        metrics = {}
        for metric_name in correlations:
            metrics[metric_name] = await self.prometheus_client.query_range(
                query=self.metric_queries[metric_name],
                start=alert.timestamp - timedelta(minutes=30),
                end=alert.timestamp + timedelta(minutes=5)
            )

        return metrics
```

### 3. Scaler Agent

```python
class ScalerAgent:
    """
    자동 스케일링 결정 및 실행
    """
    def __init__(self):
        self.k8s_client = kubernetes.client.AppsV1Api()
        self.scaling_policies = self.load_scaling_policies()

    async def evaluate_and_scale(
        self,
        analysis: RootCauseAnalysis
    ) -> ScalingAction:
        if "traffic_surge" not in [c.category for c in analysis.probable_causes]:
            return ScalingAction(action="none", reason="트래픽 급증이 아님")

        for service in analysis.alert.affected_services:
            # 현재 상태 조회
            current_state = await self.get_current_state(service)

            # 필요 리플리카 수 계산
            required_replicas = self.calculate_required_replicas(
                service=service,
                current_metrics=analysis.alert.current_value,
                policy=self.scaling_policies[service.name]
            )

            if required_replicas > current_state.replicas:
                # 스케일 아웃
                await self.scale_out(
                    service=service,
                    target_replicas=required_replicas,
                    reason=analysis
                )

                return ScalingAction(
                    action="scale_out",
                    service=service.name,
                    from_replicas=current_state.replicas,
                    to_replicas=required_replicas,
                    estimated_time=self.estimate_scaling_time(
                        required_replicas - current_state.replicas
                    )
                )

        return ScalingAction(action="none", reason="스케일링 불필요")

    async def scale_out(
        self,
        service: Service,
        target_replicas: int,
        reason: RootCauseAnalysis
    ):
        # HPA가 있으면 HPA 조정
        hpa = await self.get_hpa(service)
        if hpa:
            await self.patch_hpa_max_replicas(hpa, target_replicas)
        else:
            # Deployment 직접 스케일
            await self.k8s_client.patch_namespaced_deployment_scale(
                name=service.deployment_name,
                namespace=service.namespace,
                body={"spec": {"replicas": target_replicas}}
            )

        # 스케일링 이벤트 기록
        await self.record_scaling_event(
            service=service,
            action="scale_out",
            target_replicas=target_replicas,
            reason=str(reason.probable_causes[0])
        )
```

### 4. Deploy Agent

```python
class DeployAgent:
    """
    배포 관리 및 롤백 자동화
    """
    async def handle_deployment_issue(
        self,
        analysis: RootCauseAnalysis
    ) -> DeploymentAction:
        # 최근 배포가 원인인지 확인
        recent_deploy = await self.get_recent_deployment(
            analysis.alert.affected_services[0]
        )

        if not recent_deploy:
            return DeploymentAction(action="none")

        if "recent_deployment" in [c.category for c in analysis.probable_causes]:
            # 롤백 결정
            should_rollback = await self.evaluate_rollback(
                deployment=recent_deploy,
                analysis=analysis
            )

            if should_rollback:
                # 자동 롤백
                rollback = await self.rollback(
                    deployment=recent_deploy,
                    reason=analysis
                )

                return DeploymentAction(
                    action="rollback",
                    deployment=recent_deploy.name,
                    from_version=recent_deploy.current_version,
                    to_version=recent_deploy.previous_version,
                    status=rollback.status
                )

            # 카나리 트래픽 감소
            if recent_deploy.strategy == "canary":
                await self.reduce_canary_traffic(
                    deployment=recent_deploy,
                    target_percentage=0
                )

                return DeploymentAction(
                    action="pause_canary",
                    deployment=recent_deploy.name
                )

        return DeploymentAction(action="none")

    async def rollback(
        self,
        deployment: Deployment,
        reason: RootCauseAnalysis
    ) -> RollbackResult:
        with tracer.start_as_current_span("rollback_deployment") as span:
            span.set_attribute("deployment.name", deployment.name)
            span.set_attribute("deployment.from_version", deployment.current_version)

            # ArgoCD 롤백
            if deployment.managed_by == "argocd":
                result = await self.argocd_client.rollback(
                    app_name=deployment.name,
                    revision=deployment.previous_revision
                )
            # kubectl 롤백
            else:
                result = await self.k8s_client.rollback_deployment(
                    name=deployment.name,
                    namespace=deployment.namespace
                )

            # 롤백 검증
            await self.wait_for_rollout(deployment)

            return RollbackResult(
                status="completed",
                deployment=deployment.name,
                rolled_back_to=deployment.previous_version
            )
```

### 5. Runbook Agent

```python
class RunbookAgent:
    """
    표준 운영 절차(SOP) 자동 실행
    """
    def __init__(self):
        self.runbook_store = RunbookStore()

    async def execute_runbook(
        self,
        analysis: RootCauseAnalysis
    ) -> RunbookExecution:
        # 적합한 런북 검색
        runbook = await self.find_matching_runbook(analysis)

        if not runbook:
            # LLM으로 임시 대응 절차 생성
            runbook = await self.generate_adhoc_runbook(analysis)

        execution = RunbookExecution(
            runbook=runbook,
            steps=[]
        )

        for step in runbook.steps:
            step_result = await self.execute_step(step, analysis)
            execution.steps.append(step_result)

            if step_result.status == "failed" and step.on_failure == "stop":
                execution.status = "failed"
                break

            if step.requires_approval:
                approval = await self.wait_for_approval(step)
                if not approval.approved:
                    execution.status = "aborted"
                    break

        return execution

    async def execute_step(
        self,
        step: RunbookStep,
        context: RootCauseAnalysis
    ) -> StepResult:
        with tracer.start_as_current_span(f"runbook_step_{step.name}"):
            if step.type == "shell":
                result = await self.execute_shell(step.command, context)
            elif step.type == "api":
                result = await self.execute_api_call(step.api_config, context)
            elif step.type == "kubernetes":
                result = await self.execute_k8s_action(step.k8s_action, context)
            elif step.type == "notification":
                result = await self.send_notification(step.notification_config)

            return StepResult(
                step=step.name,
                status="success" if result.success else "failed",
                output=result.output,
                duration=result.duration
            )

# 런북 예시 (YAML)
"""
name: high-memory-usage-remediation
description: 메모리 사용량 급증 시 대응 절차
trigger:
  metric: memory_usage
  condition: "> 85%"
steps:
  - name: identify-pods
    type: kubernetes
    action: get_pods_by_memory_usage
    params:
      namespace: "{{ affected_namespace }}"
      threshold: "80%"

  - name: check-memory-leaks
    type: shell
    command: |
      kubectl top pods -n {{ affected_namespace }} --sort-by=memory

  - name: trigger-gc
    type: api
    config:
      method: POST
      url: "http://{{ service }}/admin/gc"
    on_failure: continue

  - name: restart-if-needed
    type: kubernetes
    action: rolling_restart
    params:
      deployment: "{{ affected_deployment }}"
    requires_approval: true

  - name: notify-team
    type: notification
    config:
      channel: "#sre-alerts"
      message: "Memory remediation completed for {{ service }}"
"""
```

### 6. PostMortem Agent

```python
class PostMortemAgent:
    """
    인시던트 사후 분석 보고서 자동 생성
    """
    async def generate_postmortem(
        self,
        incident: Incident
    ) -> PostMortemReport:
        # 타임라인 구성
        timeline = await self.build_timeline(incident)

        # 관련 데이터 수집
        data = IncidentData(
            alerts=await self.get_alerts(incident.id),
            actions=await self.get_actions(incident.id),
            metrics=await self.get_metrics_snapshot(incident),
            logs=await self.get_relevant_logs(incident),
            deployments=await self.get_deployments_during(incident)
        )

        # LLM으로 사후 분석 생성
        analysis = await self.llm.generate(
            incident=incident,
            timeline=timeline,
            data=data,
            template=self.postmortem_template,
            prompt="""
            인시던트에 대한 사후 분석 보고서를 작성하세요:

            ## 포함 내용
            1. 요약 (Executive Summary)
            2. 영향도 (Impact)
               - 영향받은 사용자 수
               - 서비스 중단 시간
               - 비즈니스 영향
            3. 타임라인 (Timeline)
            4. 근본 원인 (Root Cause)
            5. 대응 과정 (Response)
            6. 무엇이 잘 되었나 (What Went Well)
            7. 개선이 필요한 점 (What Needs Improvement)
            8. 액션 아이템 (Action Items)
               - 즉시 조치
               - 단기 개선
               - 장기 개선

            비난하지 않고 시스템 개선에 초점을 맞추세요.
            """
        )

        # 액션 아이템을 JIRA 티켓으로 생성
        tickets = await self.create_action_tickets(analysis.action_items)

        return PostMortemReport(
            incident_id=incident.id,
            title=f"Postmortem: {incident.title}",
            summary=analysis.summary,
            impact=analysis.impact,
            timeline=timeline,
            root_cause=analysis.root_cause,
            response_analysis=analysis.response,
            action_items=analysis.action_items,
            jira_tickets=tickets,
            generated_at=datetime.now()
        )
```

## 워크플로우

### Temporal 기반 인시던트 대응 워크플로우

```python
@workflow.defn
class IncidentResponseWorkflow:
    @workflow.run
    async def run(self, alert: Alert) -> IncidentResolution:
        incident_id = str(uuid.uuid4())

        # 1. 인시던트 생성
        incident = await workflow.execute_activity(
            create_incident,
            alert,
            incident_id,
            start_to_close_timeout=timedelta(seconds=30)
        )

        # 2. 근본 원인 분석
        analysis = await workflow.execute_activity(
            analyze_root_cause,
            alert,
            start_to_close_timeout=timedelta(minutes=5)
        )

        # 3. 자동 대응 (병렬 실행)
        scaling_task = workflow.execute_activity(
            evaluate_scaling,
            analysis,
            start_to_close_timeout=timedelta(minutes=10)
        )

        deployment_task = workflow.execute_activity(
            handle_deployment,
            analysis,
            start_to_close_timeout=timedelta(minutes=15)
        )

        runbook_task = workflow.execute_activity(
            execute_runbook,
            analysis,
            start_to_close_timeout=timedelta(minutes=30)
        )

        # 4. 알림 발송
        await workflow.execute_activity(
            notify_stakeholders,
            incident,
            analysis,
            start_to_close_timeout=timedelta(seconds=30)
        )

        # 병렬 작업 완료 대기
        scaling_result, deployment_result, runbook_result = await asyncio.gather(
            scaling_task, deployment_task, runbook_task
        )

        # 5. 상황 모니터링
        resolved = await workflow.execute_activity(
            monitor_recovery,
            incident,
            start_to_close_timeout=timedelta(hours=1),
            heartbeat_timeout=timedelta(minutes=5)
        )

        # 6. 인시던트 종료
        await workflow.execute_activity(
            close_incident,
            incident,
            resolved,
            start_to_close_timeout=timedelta(seconds=30)
        )

        # 7. 사후 분석 (비동기)
        await workflow.start_child_workflow(
            PostMortemWorkflow.run,
            incident,
            id=f"postmortem-{incident_id}"
        )

        return IncidentResolution(
            incident_id=incident_id,
            resolution_time=datetime.now() - incident.created_at,
            actions_taken=[scaling_result, deployment_result, runbook_result],
            status="resolved" if resolved else "escalated"
        )
```

## 기술 구현

### Vue3 + Three.js 인프라 토폴로지 시각화

```typescript
// InfrastructureTopology.vue
<template>
  <div ref="container" class="topology-container">
    <div class="controls">
      <q-btn-toggle
        v-model="viewMode"
        :options="[
          {label: '물리', value: 'physical'},
          {label: '논리', value: 'logical'},
          {label: '서비스', value: 'service'}
        ]"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import * as THREE from 'three'
import { ForceGraph3D } from '3d-force-graph'

const container = ref<HTMLDivElement>()
const viewMode = ref('service')
let graph: ForceGraph3D

onMounted(async () => {
  const topology = await fetchTopology()

  graph = ForceGraph3D()(container.value!)
    .graphData(topology)
    .nodeThreeObject(node => createNodeObject(node))
    .linkThreeObject(link => createLinkObject(link))
    .onNodeClick(handleNodeClick)
    .d3Force('charge', d3.forceManyBody().strength(-100))

  // 실시간 상태 업데이트
  setupRealtimeUpdates()
})

function createNodeObject(node: TopologyNode): THREE.Object3D {
  const group = new THREE.Group()

  // 노드 타입에 따른 지오메트리
  let geometry: THREE.BufferGeometry
  switch (node.type) {
    case 'kubernetes_cluster':
      geometry = new THREE.BoxGeometry(10, 10, 10)
      break
    case 'namespace':
      geometry = new THREE.CylinderGeometry(6, 6, 8, 6)
      break
    case 'pod':
      geometry = new THREE.SphereGeometry(3, 16, 16)
      break
    case 'service':
      geometry = new THREE.OctahedronGeometry(4)
      break
    default:
      geometry = new THREE.BoxGeometry(4, 4, 4)
  }

  // 상태에 따른 색상
  const material = new THREE.MeshPhongMaterial({
    color: getStatusColor(node.status),
    transparent: true,
    opacity: node.status === 'healthy' ? 1 : 0.7
  })

  const mesh = new THREE.Mesh(geometry, material)
  group.add(mesh)

  // 상태 표시 링
  if (node.status !== 'healthy') {
    const ringGeometry = new THREE.RingGeometry(5, 6, 32)
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: getStatusColor(node.status),
      side: THREE.DoubleSide
    })
    const ring = new THREE.Mesh(ringGeometry, ringMaterial)
    group.add(ring)

    // 펄스 애니메이션
    animatePulse(ring)
  }

  // 라벨
  const label = createTextSprite(node.name)
  label.position.y = 8
  group.add(label)

  return group
}

function setupRealtimeUpdates() {
  const ws = new WebSocket('ws://localhost:8000/ws/topology/updates')

  ws.onmessage = (event) => {
    const update = JSON.parse(event.data)

    switch (update.type) {
      case 'node_status_change':
        updateNodeStatus(update.nodeId, update.status)
        break
      case 'metrics_update':
        updateNodeMetrics(update.nodeId, update.metrics)
        break
      case 'alert':
        highlightNode(update.nodeId, 'alert')
        break
    }
  }
}

function updateNodeStatus(nodeId: string, status: string) {
  const nodeObject = graph.nodeThreeObject(nodeId)
  if (nodeObject) {
    const mesh = nodeObject.children[0] as THREE.Mesh
    const material = mesh.material as THREE.MeshPhongMaterial
    material.color.setHex(getStatusColor(status))
  }
}
</script>
```

## 모니터링

### OpenTelemetry 통합

```python
from opentelemetry import trace, metrics
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

# 트레이서 설정
tracer = trace.get_tracer(__name__)
meter = metrics.get_meter(__name__)

# 인시던트 메트릭
incident_duration = meter.create_histogram(
    "devops.incident.duration",
    description="인시던트 해결 시간",
    unit="seconds"
)

scaling_events = meter.create_counter(
    "devops.scaling.events",
    description="스케일링 이벤트 수"
)

deployment_rollbacks = meter.create_counter(
    "devops.deployment.rollbacks",
    description="롤백 횟수"
)

mttr = meter.create_gauge(
    "devops.mttr",
    description="평균 복구 시간 (Mean Time To Recovery)",
    unit="minutes"
)
```

## 확장 포인트

1. **Chaos Engineering 통합**: 자동 장애 주입 및 복원력 테스트
2. **비용 최적화 에이전트**: 리소스 사용량 분석 및 비용 절감 제안
3. **보안 자동화**: CVE 스캐닝 및 자동 패치
4. **GitOps 통합**: ArgoCD, Flux와의 심층 통합
