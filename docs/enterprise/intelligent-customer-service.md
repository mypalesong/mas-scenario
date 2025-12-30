---
sidebar_position: 1
---

# 지능형 고객 서비스 센터

## 개요

24/7 운영되는 AI 기반 고객 서비스 센터로, 다국어 지원, 감정 분석, 자동 에스컬레이션을 제공하는 멀티 에이전트 시스템입니다.

## 사용자 스토리

### 시나리오: 환불 요청 처리

> **고객 김민수**는 온라인으로 구매한 노트북에 결함이 있어 환불을 요청하려고 합니다.

1. 김민수가 채팅창에 "노트북 환불하고 싶어요"를 입력
2. **Router Agent**가 의도를 분석하여 환불 워크플로우로 라우팅
3. **Order Agent**가 주문 정보를 조회하고 환불 가능 여부 확인
4. **Sentiment Agent**가 고객의 감정 상태를 분석 (불만족 감지)
5. **Policy Agent**가 환불 정책을 확인하고 자동 승인 조건 검토
6. **Resolution Agent**가 환불 처리를 진행하고 결과를 안내
7. 고객 만족도가 낮으면 **Escalation Agent**가 인간 상담원에게 전달

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Frontend (Vue3 + Quasar)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐   │
│  │  Chat Widget │  │ Admin Panel  │  │  Analytics Dashboard     │   │
│  └──────────────┘  └──────────────┘  └──────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    WebSocket / REST API
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                         FastAPI Gateway                              │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                    Session Manager                            │   │
│  │              (Conversation State, User Context)               │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                │
                         LangGraph Orchestrator
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │                           │                           │
┌───▼───┐  ┌───────────┐  ┌────▼────┐  ┌─────────┐  ┌─────▼─────┐
│Router │  │ Sentiment │  │  Order  │  │ Policy  │  │Resolution │
│ Agent │  │   Agent   │  │  Agent  │  │  Agent  │  │   Agent   │
└───────┘  └───────────┘  └─────────┘  └─────────┘  └───────────┘
    │                           │                           │
    │      ┌───────────────────────────────────────────┐    │
    └─────►│         Temporal Workflow Engine          │◄───┘
           │   (Long-running processes, Retries)       │
           └───────────────────────────────────────────┘
                                │
           ┌────────────────────┼────────────────────┐
           │                    │                    │
     ┌─────▼─────┐       ┌─────▼─────┐       ┌─────▼─────┐
     │  Order DB │       │  CRM API  │       │ Payment   │
     │           │       │           │       │  Gateway  │
     └───────────┘       └───────────┘       └───────────┘
```

## 에이전트 정의

### 1. Router Agent
```python
class RouterAgent:
    """
    사용자 메시지를 분석하여 적절한 워크플로우로 라우팅
    """
    capabilities = [
        "intent_classification",
        "language_detection",
        "urgency_assessment"
    ]

    def route(self, message: str) -> WorkflowType:
        # LLM을 사용한 의도 분류
        intent = self.classify_intent(message)
        return self.workflow_mapping[intent]
```

### 2. Sentiment Agent
```python
class SentimentAgent:
    """
    고객 감정 상태를 실시간으로 분석하고 에스컬레이션 결정
    """
    thresholds = {
        "escalation": -0.7,
        "priority_boost": -0.5,
        "satisfaction_alert": 0.8
    }

    def analyze(self, conversation: List[Message]) -> SentimentScore:
        # 대화 전체 맥락에서 감정 분석
        return self.model.predict(conversation)
```

### 3. Order Agent
```python
class OrderAgent:
    """
    주문 정보 조회 및 주문 관련 작업 수행
    """
    tools = [
        "lookup_order",
        "check_return_eligibility",
        "initiate_return",
        "track_shipment"
    ]

    async def process(self, order_id: str, action: str) -> OrderResult:
        # Temporal activity로 외부 API 호출
        return await workflow.execute_activity(
            self.tools[action],
            order_id,
            start_to_close_timeout=timedelta(seconds=30)
        )
```

### 4. Policy Agent
```python
class PolicyAgent:
    """
    회사 정책을 기반으로 자동 승인/거부 결정
    """
    def evaluate(self, request: RefundRequest) -> PolicyDecision:
        # RAG를 활용한 정책 문서 검색 및 적용
        relevant_policies = self.retrieve_policies(request.category)
        return self.llm.evaluate(request, relevant_policies)
```

### 5. Resolution Agent
```python
class ResolutionAgent:
    """
    최종 해결책 실행 및 고객 안내
    """
    def execute(self, decision: PolicyDecision) -> Resolution:
        if decision.auto_approved:
            return self.auto_process(decision)
        else:
            return self.request_human_review(decision)
```

## 워크플로우

### Temporal Workflow 정의

```python
@workflow.defn
class CustomerServiceWorkflow:
    @workflow.run
    async def run(self, session_id: str, initial_message: str):
        # 1. 라우팅
        route = await workflow.execute_activity(
            route_message,
            initial_message,
            start_to_close_timeout=timedelta(seconds=10)
        )

        # 2. 병렬 처리: 감정 분석 + 컨텍스트 수집
        sentiment_task = workflow.execute_activity(
            analyze_sentiment,
            session_id,
            start_to_close_timeout=timedelta(seconds=5)
        )
        context_task = workflow.execute_activity(
            gather_context,
            session_id,
            start_to_close_timeout=timedelta(seconds=10)
        )

        sentiment, context = await asyncio.gather(
            sentiment_task, context_task
        )

        # 3. 에스컬레이션 체크
        if sentiment.score < -0.7:
            await workflow.execute_activity(
                escalate_to_human,
                session_id,
                start_to_close_timeout=timedelta(minutes=5)
            )
            return

        # 4. 자동 처리
        resolution = await workflow.execute_activity(
            resolve_issue,
            route,
            context,
            start_to_close_timeout=timedelta(minutes=2)
        )

        return resolution
```

### LangGraph 상태 머신

```python
from langgraph.graph import StateGraph, END

class ConversationState(TypedDict):
    messages: List[Message]
    current_intent: str
    sentiment_score: float
    context: Dict
    resolution: Optional[Resolution]

def create_customer_service_graph():
    workflow = StateGraph(ConversationState)

    # 노드 추가
    workflow.add_node("router", router_node)
    workflow.add_node("sentiment", sentiment_node)
    workflow.add_node("order_lookup", order_lookup_node)
    workflow.add_node("policy_check", policy_check_node)
    workflow.add_node("resolution", resolution_node)
    workflow.add_node("escalation", escalation_node)

    # 엣지 정의
    workflow.add_edge("router", "sentiment")
    workflow.add_conditional_edges(
        "sentiment",
        should_escalate,
        {
            True: "escalation",
            False: "order_lookup"
        }
    )
    workflow.add_edge("order_lookup", "policy_check")
    workflow.add_edge("policy_check", "resolution")
    workflow.add_edge("resolution", END)
    workflow.add_edge("escalation", END)

    return workflow.compile()
```

## 기술 구현

### FastAPI 엔드포인트

```python
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

@app.websocket("/ws/chat/{session_id}")
async def chat_websocket(websocket: WebSocket, session_id: str):
    await websocket.accept()

    graph = create_customer_service_graph()
    state = ConversationState(
        messages=[],
        current_intent="",
        sentiment_score=0.0,
        context={},
        resolution=None
    )

    try:
        while True:
            message = await websocket.receive_text()
            state["messages"].append(Message(role="user", content=message))

            # LangGraph 실행
            async for event in graph.astream(state):
                if "response" in event:
                    await websocket.send_json({
                        "type": "message",
                        "content": event["response"]
                    })
                if "status" in event:
                    await websocket.send_json({
                        "type": "status",
                        "content": event["status"]
                    })
    except WebSocketDisconnect:
        logger.info(f"Session {session_id} disconnected")
```

### Vue3 + Quasar 채팅 컴포넌트

```vue
<template>
  <q-page class="chat-container">
    <q-scroll-area class="message-area">
      <div v-for="msg in messages" :key="msg.id"
           :class="['message', msg.role]">
        <q-chat-message
          :name="msg.role === 'user' ? '나' : 'AI 상담원'"
          :text="[msg.content]"
          :sent="msg.role === 'user'"
          :stamp="formatTime(msg.timestamp)"
        />
      </div>
    </q-scroll-area>

    <q-input
      v-model="inputMessage"
      @keyup.enter="sendMessage"
      placeholder="메시지를 입력하세요..."
      filled
    >
      <template v-slot:append>
        <q-btn round flat icon="send" @click="sendMessage" />
      </template>
    </q-input>
  </q-page>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

const messages = ref<Message[]>([])
const inputMessage = ref('')
let ws: WebSocket

onMounted(() => {
  ws = new WebSocket(`ws://localhost:8000/ws/chat/${sessionId}`)
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data)
    if (data.type === 'message') {
      messages.value.push({
        id: Date.now(),
        role: 'assistant',
        content: data.content,
        timestamp: new Date()
      })
    }
  }
})

const sendMessage = () => {
  if (inputMessage.value.trim()) {
    messages.value.push({
      id: Date.now(),
      role: 'user',
      content: inputMessage.value,
      timestamp: new Date()
    })
    ws.send(inputMessage.value)
    inputMessage.value = ''
  }
}
</script>
```

## 모니터링

### OpenTelemetry 설정

```python
from opentelemetry import trace
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter

# 트레이서 설정
tracer = trace.get_tracer(__name__)

# FastAPI 자동 계측
FastAPIInstrumentor.instrument_app(app)

# 커스텀 스팬 생성
@tracer.start_as_current_span("route_message")
async def route_message(message: str) -> WorkflowType:
    span = trace.get_current_span()
    span.set_attribute("message.length", len(message))

    intent = await classify_intent(message)
    span.set_attribute("intent", intent)

    return workflow_mapping[intent]
```

### 메트릭 수집

```python
from opentelemetry import metrics

meter = metrics.get_meter(__name__)

# 카운터
conversation_counter = meter.create_counter(
    "customer_service.conversations",
    description="Number of conversations"
)

# 히스토그램
resolution_time = meter.create_histogram(
    "customer_service.resolution_time",
    description="Time to resolve issues",
    unit="seconds"
)

# 게이지
active_sessions = meter.create_up_down_counter(
    "customer_service.active_sessions",
    description="Currently active chat sessions"
)
```

## 확장 포인트

1. **다국어 지원**: Router Agent에 언어 감지 및 번역 기능 추가
2. **음성 지원**: STT/TTS 통합으로 음성 채팅 지원
3. **예측 분석**: 이탈 예측 모델로 선제적 대응
4. **지식 베이스 학습**: 해결된 케이스로부터 자동 학습
