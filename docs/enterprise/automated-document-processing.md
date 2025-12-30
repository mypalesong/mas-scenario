---
sidebar_position: 2
---

# 자동화된 문서 처리 파이프라인

## 개요

계약서, 인보이스, 이력서 등 다양한 문서를 자동으로 분류, 추출, 검증하고 적절한 시스템에 라우팅하는 멀티 에이전트 문서 처리 시스템입니다.

## 사용자 스토리

### 시나리오: 계약서 자동 검토 및 승인

> **법무팀 박지영**은 매일 수십 건의 계약서를 검토해야 합니다. 이 시스템은 표준 계약은 자동 승인하고, 비표준 조항이 있는 계약만 법무팀에 전달합니다.

1. 영업팀에서 신규 계약서 PDF 업로드
2. **Classifier Agent**가 문서 유형을 "서비스 계약"으로 분류
3. **Extractor Agent**가 핵심 조항 추출 (금액, 기간, SLA 등)
4. **Validator Agent**가 추출된 정보의 정확성 검증
5. **Compliance Agent**가 회사 정책 및 법적 요구사항 준수 여부 확인
6. 표준 계약이면 **Approval Agent**가 자동 승인
7. 비표준 조항 발견 시 법무팀에 알림과 함께 하이라이트된 문서 전달
8. 승인된 계약은 **Integration Agent**가 ERP/CRM에 자동 등록

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Document Upload Portal                           │
│                    (Vue3 + Quasar Drag&Drop)                        │
└─────────────────────────────────────────────────────────────────────┘
                                │
                          File Upload API
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                         FastAPI Gateway                              │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │              Document Queue (Redis/RabbitMQ)                   │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
    ┌─────────▼─────────┐ ┌────▼────┐ ┌─────────▼─────────┐
    │   OCR Service     │ │Classifier│ │   Extractor       │
    │  (Vision LLM)     │ │  Agent   │ │     Agent         │
    └───────────────────┘ └─────────┘ └───────────────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
    ┌─────────▼─────────┐ ┌────▼────┐ ┌─────────▼─────────┐
    │   Validator       │ │Compliance│ │   Approval        │
    │     Agent         │ │  Agent   │ │     Agent         │
    └───────────────────┘ └─────────┘ └───────────────────┘
                                │
                    ┌───────────┴───────────┐
                    │                       │
          ┌─────────▼─────────┐   ┌────────▼────────┐
          │  Integration       │   │  Notification   │
          │     Agent          │   │     Agent       │
          │  (ERP/CRM API)     │   │  (Email/Slack)  │
          └───────────────────┘   └─────────────────┘
                                │
                    Temporal Workflow Engine
                    (Saga Pattern for rollback)
```

## 에이전트 정의

### 1. Classifier Agent

```python
class ClassifierAgent:
    """
    문서 유형을 분류하고 처리 파이프라인 결정
    """
    document_types = [
        "contract",
        "invoice",
        "resume",
        "purchase_order",
        "legal_notice",
        "report"
    ]

    async def classify(self, document: Document) -> Classification:
        # 멀티모달 LLM을 사용한 문서 분류
        with tracer.start_as_current_span("classify_document") as span:
            # 첫 페이지 이미지 분석
            first_page = await self.extract_first_page(document)

            classification = await self.llm.classify(
                image=first_page,
                prompt="이 문서의 유형을 분류하세요.",
                categories=self.document_types
            )

            span.set_attribute("document.type", classification.type)
            span.set_attribute("confidence", classification.confidence)

            return classification
```

### 2. Extractor Agent

```python
class ExtractorAgent:
    """
    문서 유형에 따른 핵심 정보 추출
    """
    extraction_schemas = {
        "contract": ContractSchema,
        "invoice": InvoiceSchema,
        "resume": ResumeSchema
    }

    async def extract(
        self,
        document: Document,
        doc_type: str
    ) -> ExtractedData:
        schema = self.extraction_schemas[doc_type]

        # 구조화된 출력을 위한 Function Calling
        extracted = await self.llm.extract(
            document=document,
            schema=schema,
            examples=self.get_examples(doc_type)
        )

        return extracted

# 계약서 스키마 예시
class ContractSchema(BaseModel):
    parties: List[Party]
    effective_date: date
    termination_date: Optional[date]
    contract_value: Money
    payment_terms: str
    sla_terms: Optional[List[SLATerm]]
    termination_clauses: List[str]
    special_conditions: List[str]
```

### 3. Validator Agent

```python
class ValidatorAgent:
    """
    추출된 데이터의 정확성과 일관성 검증
    """
    async def validate(
        self,
        extracted: ExtractedData,
        original: Document
    ) -> ValidationResult:
        errors = []
        warnings = []

        # 1. 필수 필드 검증
        for field in self.required_fields[extracted.doc_type]:
            if not getattr(extracted, field, None):
                errors.append(f"필수 필드 누락: {field}")

        # 2. 크로스 필드 검증
        if extracted.termination_date:
            if extracted.termination_date < extracted.effective_date:
                errors.append("종료일이 시작일보다 빠릅니다")

        # 3. LLM 기반 논리 검증
        logic_check = await self.llm.verify(
            extracted=extracted,
            original_text=original.text,
            prompt="추출된 정보가 원본 문서와 일치하는지 검증하세요"
        )

        if not logic_check.is_valid:
            errors.extend(logic_check.errors)

        return ValidationResult(
            is_valid=len(errors) == 0,
            errors=errors,
            warnings=warnings
        )
```

### 4. Compliance Agent

```python
class ComplianceAgent:
    """
    규정 준수 및 리스크 분석
    """
    def __init__(self):
        self.policy_store = VectorStore("company_policies")
        self.legal_store = VectorStore("legal_requirements")

    async def check_compliance(
        self,
        document: Document,
        extracted: ExtractedData
    ) -> ComplianceResult:
        # RAG로 관련 정책 검색
        relevant_policies = await self.policy_store.search(
            query=extracted.summary,
            top_k=5
        )

        # 각 정책 항목 준수 여부 확인
        violations = []
        risks = []

        for policy in relevant_policies:
            check = await self.llm.evaluate(
                document=document,
                policy=policy,
                prompt="이 문서가 해당 정책을 준수하는지 평가하세요"
            )

            if not check.compliant:
                violations.append(Violation(
                    policy=policy,
                    reason=check.reason,
                    severity=check.severity
                ))

            if check.risk_level > 0.5:
                risks.append(Risk(
                    description=check.risk_description,
                    level=check.risk_level
                ))

        return ComplianceResult(
            is_compliant=len(violations) == 0,
            violations=violations,
            risks=risks
        )
```

### 5. Approval Agent

```python
class ApprovalAgent:
    """
    자동 승인 규칙 적용 및 승인 워크플로우 관리
    """
    auto_approval_rules = {
        "contract": [
            Rule("value", "<=", 10_000_000),  # 1천만원 이하
            Rule("duration", "<=", 365),       # 1년 이하
            Rule("is_standard_template", "==", True)
        ]
    }

    async def process_approval(
        self,
        document: Document,
        extracted: ExtractedData,
        compliance: ComplianceResult
    ) -> ApprovalDecision:
        # 자동 승인 조건 확인
        if self.can_auto_approve(extracted, compliance):
            return ApprovalDecision(
                approved=True,
                type="automatic",
                reason="모든 자동 승인 조건 충족"
            )

        # 수동 승인 필요
        approver = self.determine_approver(extracted, compliance)

        await self.notification_service.send(
            to=approver,
            template="approval_request",
            data={
                "document": document,
                "extracted": extracted,
                "risks": compliance.risks
            }
        )

        # Temporal Signal 대기
        approved = await workflow.wait_for_signal("approval_decision")

        return ApprovalDecision(
            approved=approved.decision,
            type="manual",
            approver=approver,
            reason=approved.reason
        )
```

## 워크플로우

### Temporal Workflow with Saga Pattern

```python
@workflow.defn
class DocumentProcessingWorkflow:
    @workflow.run
    async def run(self, document_id: str) -> ProcessingResult:
        saga = Saga()

        try:
            # 1. 문서 분류
            classification = await workflow.execute_activity(
                classify_document,
                document_id,
                start_to_close_timeout=timedelta(seconds=30)
            )

            # 2. 정보 추출
            extracted = await workflow.execute_activity(
                extract_information,
                document_id,
                classification,
                start_to_close_timeout=timedelta(minutes=2)
            )
            saga.add_compensation(delete_extracted_data, extracted.id)

            # 3. 검증
            validation = await workflow.execute_activity(
                validate_extraction,
                extracted,
                start_to_close_timeout=timedelta(seconds=30)
            )

            if not validation.is_valid:
                await workflow.execute_activity(
                    notify_validation_failure,
                    document_id,
                    validation.errors
                )
                return ProcessingResult(
                    status="validation_failed",
                    errors=validation.errors
                )

            # 4. 규정 준수 확인
            compliance = await workflow.execute_activity(
                check_compliance,
                document_id,
                extracted,
                start_to_close_timeout=timedelta(minutes=1)
            )

            # 5. 승인 프로세스
            approval = await workflow.execute_activity(
                process_approval,
                document_id,
                extracted,
                compliance,
                start_to_close_timeout=timedelta(days=7)  # 수동 승인 대기
            )
            saga.add_compensation(revoke_approval, approval.id)

            if not approval.approved:
                await saga.compensate()
                return ProcessingResult(
                    status="rejected",
                    reason=approval.reason
                )

            # 6. 시스템 통합
            integration = await workflow.execute_activity(
                integrate_to_systems,
                document_id,
                extracted,
                start_to_close_timeout=timedelta(minutes=5)
            )
            saga.add_compensation(rollback_integration, integration.id)

            return ProcessingResult(
                status="completed",
                document_id=document_id,
                integration_ids=integration.ids
            )

        except Exception as e:
            await saga.compensate()
            raise
```

## 기술 구현

### FastAPI 문서 업로드 API

```python
from fastapi import FastAPI, UploadFile, BackgroundTasks
from temporalio.client import Client

app = FastAPI()

@app.post("/documents/upload")
async def upload_document(
    file: UploadFile,
    background_tasks: BackgroundTasks,
    category: Optional[str] = None
):
    # 1. 파일 저장
    document_id = str(uuid.uuid4())
    file_path = await save_file(file, document_id)

    # 2. 문서 레코드 생성
    document = await Document.create(
        id=document_id,
        filename=file.filename,
        file_path=file_path,
        category=category,
        status="pending"
    )

    # 3. Temporal 워크플로우 시작
    client = await Client.connect("localhost:7233")

    await client.start_workflow(
        DocumentProcessingWorkflow.run,
        document_id,
        id=f"doc-processing-{document_id}",
        task_queue="document-processing"
    )

    return {
        "document_id": document_id,
        "status": "processing_started"
    }

@app.get("/documents/{document_id}/status")
async def get_document_status(document_id: str):
    client = await Client.connect("localhost:7233")

    handle = client.get_workflow_handle(f"doc-processing-{document_id}")

    try:
        result = await handle.result()
        return {"status": "completed", "result": result}
    except Exception:
        description = await handle.describe()
        return {
            "status": description.status.name,
            "running": description.status == WorkflowExecutionStatus.RUNNING
        }
```

### Vue3 + Quasar 업로드 컴포넌트

```vue
<template>
  <q-page class="q-pa-md">
    <q-uploader
      url="/api/documents/upload"
      label="문서를 드래그하여 업로드"
      multiple
      accept=".pdf,.doc,.docx,.jpg,.png"
      @uploaded="onUploaded"
      @failed="onFailed"
      style="max-width: 600px; margin: 0 auto;"
    >
      <template v-slot:header="scope">
        <div class="row no-wrap items-center q-pa-sm q-gutter-xs">
          <q-btn icon="add_box" @click="scope.pickFiles" round flat>
            <q-tooltip>파일 선택</q-tooltip>
          </q-btn>
          <q-btn icon="cloud_upload" @click="scope.upload" round flat>
            <q-tooltip>업로드</q-tooltip>
          </q-btn>
        </div>
      </template>
    </q-uploader>

    <q-list class="q-mt-lg">
      <q-item v-for="doc in uploadedDocuments" :key="doc.id">
        <q-item-section avatar>
          <q-icon :name="getDocIcon(doc.type)" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ doc.filename }}</q-item-label>
          <q-item-label caption>
            <q-chip
              :color="getStatusColor(doc.status)"
              text-color="white"
              size="sm"
            >
              {{ doc.status }}
            </q-chip>
          </q-item-label>
        </q-item-section>
        <q-item-section side>
          <q-btn
            flat
            round
            icon="visibility"
            @click="viewDocument(doc)"
          />
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useQuasar } from 'quasar'

const $q = useQuasar()
const uploadedDocuments = ref([])

const onUploaded = (info) => {
  const response = JSON.parse(info.xhr.response)
  $q.notify({
    message: '문서가 업로드되어 처리 중입니다',
    color: 'positive'
  })
  pollStatus(response.document_id)
}

const pollStatus = async (documentId: string) => {
  const interval = setInterval(async () => {
    const status = await fetch(`/api/documents/${documentId}/status`)
    const data = await status.json()

    if (data.status === 'completed') {
      clearInterval(interval)
      $q.notify({ message: '문서 처리 완료', color: 'positive' })
      refreshDocuments()
    } else if (data.status === 'failed') {
      clearInterval(interval)
      $q.notify({ message: '문서 처리 실패', color: 'negative' })
    }
  }, 5000)
}
</script>
```

## 모니터링

### 처리 파이프라인 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter(__name__)

# 문서 처리 지표
documents_processed = meter.create_counter(
    "document.processed",
    description="처리된 문서 수"
)

processing_duration = meter.create_histogram(
    "document.processing_duration",
    description="문서 처리 시간",
    unit="seconds"
)

extraction_accuracy = meter.create_histogram(
    "document.extraction_accuracy",
    description="추출 정확도"
)

# 에이전트별 지표
agent_invocations = meter.create_counter(
    "agent.invocations",
    description="에이전트 호출 수"
)
```

## 확장 포인트

1. **OCR 개선**: 손글씨 인식, 다국어 문서 지원
2. **템플릿 학습**: 새로운 문서 양식 자동 학습
3. **버전 관리**: 문서 수정 이력 추적
4. **전자 서명 통합**: DocuSign, 카카오페이 인증 연동
