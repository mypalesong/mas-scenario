---
sidebar_position: 2
---

# 원격 진료 어시스턴트

## 개요

환자의 증상 수집, 의료진 지원, 후속 관리를 자동화하는 멀티 에이전트 원격 의료 지원 시스템입니다.

## 사용자 스토리

### 시나리오: AI 지원 원격 진료

> **환자 박지은**이 두통과 피로감으로 원격 진료를 신청합니다.

1. **Intake Agent**가 증상, 병력, 현재 복용약 등 사전 정보 수집
2. **Triage Agent**가 긴급도 평가 및 적절한 진료과 연결
3. **Symptom Agent**가 추가 증상 탐색 및 감별 진단 지원
4. **Documentation Agent**가 진료 기록 자동 작성
5. **Prescription Agent**가 처방 보조 및 약물 상호작용 확인
6. **Education Agent**가 환자에게 질환 및 치료 설명
7. **Follow-up Agent**가 치료 경과 모니터링 및 후속 조치

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Patient Portal                                    │
│                 (Vue3 + Quasar + WebRTC)                            │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Symptom Form │ │  Video Call    │ │     Health Records         │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                    Provider Portal                                   │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Patient List │ │   AI Insights  │ │     Prescription Tool      │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    FastAPI Telemedicine Server
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                   LangGraph Medical Orchestrator                     │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │ Intake  │   │ Triage  │   │ Symptom │   │Document-│
    │  Agent  │   │  Agent  │   │  Agent  │   │ ation   │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Prescrip-│   │Education│   │Follow-up│   │ Alert   │
    │  tion   │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │   EHR   │            │Knowledge│            │   Drug  │
   │ System  │            │  Base   │            │   DB    │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Intake Agent

```python
class IntakeAgent:
    """
    환자 사전 정보 수집
    """
    async def collect_intake(
        self,
        patient_id: str
    ) -> IntakeData:
        # 기존 의료 기록 조회
        medical_history = await self.ehr.get_history(patient_id)

        # 대화형 증상 수집
        symptoms = await self.collect_symptoms(patient_id)

        # 추가 정보 수집
        additional_info = await self.llm.interview(
            medical_history=medical_history,
            symptoms=symptoms,
            prompt="""
            환자의 증상과 병력을 바탕으로 추가로 확인이 필요한 정보를 질문하세요.

            확인 항목:
            1. 증상 발현 시기 및 기간
            2. 증상의 특성 (위치, 강도, 양상)
            3. 악화/완화 요인
            4. 동반 증상
            5. 현재 복용 중인 약물
            6. 알레르기 이력
            7. 가족력

            환자 친화적이고 이해하기 쉬운 언어로 질문하세요.
            """
        )

        return IntakeData(
            patient_id=patient_id,
            chief_complaint=symptoms.chief_complaint,
            symptoms=symptoms.all_symptoms,
            medical_history=medical_history,
            current_medications=additional_info.medications,
            allergies=additional_info.allergies,
            vital_signs=await self.collect_vitals(patient_id)
        )

    async def collect_symptoms(
        self,
        patient_id: str
    ) -> SymptomCollection:
        """구조화된 증상 수집"""
        messages = []
        symptoms = []

        # 초기 질문
        response = await self.send_question(
            patient_id,
            "오늘 어떤 증상으로 진료를 받으시려고 하시나요?"
        )
        messages.append(response)

        # LLM으로 증상 추출 및 후속 질문
        while len(messages) < 10:  # 최대 10회 대화
            extraction = await self.llm.extract(
                conversation=messages,
                prompt="""
                대화에서 언급된 증상을 추출하고,
                추가 확인이 필요한 증상에 대해 후속 질문을 생성하세요.

                각 증상에 대해:
                - 증상명
                - 심각도 (1-10)
                - 빈도
                - 기간
                - 관련 정보 충분 여부
                """
            )

            symptoms.extend(extraction.symptoms)

            if extraction.needs_more_info:
                response = await self.send_question(
                    patient_id,
                    extraction.next_question
                )
                messages.append(response)
            else:
                break

        return SymptomCollection(
            chief_complaint=symptoms[0] if symptoms else None,
            all_symptoms=symptoms
        )
```

### 2. Triage Agent

```python
class TriageAgent:
    """
    긴급도 평가 및 진료 연결
    """
    urgency_levels = {
        "emergency": 1,      # 즉시 응급실
        "urgent": 2,         # 24시간 내 진료 필요
        "semi_urgent": 3,    # 48시간 내 진료 권장
        "non_urgent": 4,     # 정기 진료 가능
        "self_care": 5       # 자가 관리 가능
    }

    async def triage(
        self,
        intake: IntakeData
    ) -> TriageResult:
        # 긴급 증상 체크 (Red Flags)
        red_flags = self.check_red_flags(intake.symptoms)

        if red_flags:
            return TriageResult(
                urgency=1,
                reason="응급 증상 감지",
                red_flags=red_flags,
                action="즉시 응급실 방문 권고"
            )

        # LLM 기반 긴급도 평가
        assessment = await self.llm.assess(
            intake=intake,
            prompt="""
            환자 정보를 바탕으로 긴급도를 평가하세요.

            평가 기준:
            1. 생명 위협 가능성
            2. 증상의 급성/만성 여부
            3. 악화 가능성
            4. 환자의 취약성 (나이, 기저질환)

            긴급도 수준:
            - 1 (응급): 즉각적 치료 필요
            - 2 (급함): 24시간 내 진료 필요
            - 3 (준급함): 48시간 내 진료 권장
            - 4 (비급함): 정기 진료 가능
            - 5 (자가관리): 자가 치료 가능

            판단 근거를 함께 제시하세요.
            """
        )

        # 적절한 진료과 결정
        specialty = await self.recommend_specialty(
            intake.symptoms,
            intake.medical_history
        )

        return TriageResult(
            urgency=assessment.urgency_level,
            reason=assessment.reasoning,
            recommended_specialty=specialty,
            estimated_wait_time=self.estimate_wait(specialty),
            pre_visit_instructions=await self.generate_instructions(
                intake, assessment.urgency_level
            )
        )

    def check_red_flags(
        self,
        symptoms: List[Symptom]
    ) -> List[RedFlag]:
        """응급 증상 체크"""
        red_flags = []

        emergency_symptoms = {
            "chest_pain": ["심장마비 의심", "즉시 119 호출"],
            "difficulty_breathing": ["호흡곤란", "즉시 응급 조치 필요"],
            "severe_bleeding": ["대량 출혈", "지혈 후 응급실"],
            "loss_of_consciousness": ["의식 소실", "즉시 응급실"],
            "stroke_symptoms": ["뇌졸중 의심", "즉시 119 호출"]
        }

        for symptom in symptoms:
            if symptom.name in emergency_symptoms:
                red_flags.append(RedFlag(
                    symptom=symptom.name,
                    severity=emergency_symptoms[symptom.name][0],
                    action=emergency_symptoms[symptom.name][1]
                ))

        return red_flags
```

### 3. Symptom Agent

```python
class SymptomAgent:
    """
    증상 분석 및 감별 진단 지원
    """
    def __init__(self):
        self.medical_kb = MedicalKnowledgeBase()
        self.symptom_checker = SymptomChecker()

    async def analyze_symptoms(
        self,
        intake: IntakeData
    ) -> SymptomAnalysis:
        # 증상 패턴 분석
        patterns = self.symptom_checker.find_patterns(intake.symptoms)

        # 가능한 진단 목록 생성
        differential = await self.generate_differential(
            symptoms=intake.symptoms,
            history=intake.medical_history,
            demographics=intake.patient_demographics
        )

        # 추가 확인 필요 증상
        follow_up_questions = await self.llm.generate(
            symptoms=intake.symptoms,
            differential=differential,
            prompt="""
            감별 진단을 좁히기 위해 추가로 확인해야 할 증상이나 정보를 제시하세요.

            각 질문에 대해:
            - 어떤 진단을 확인/배제하기 위한 것인지
            - 환자에게 어떻게 질문해야 하는지
            """
        )

        return SymptomAnalysis(
            symptom_patterns=patterns,
            differential_diagnoses=differential,
            follow_up_questions=follow_up_questions,
            confidence=self.calculate_confidence(differential)
        )

    async def generate_differential(
        self,
        symptoms: List[Symptom],
        history: MedicalHistory,
        demographics: Demographics
    ) -> List[DifferentialDiagnosis]:
        """감별 진단 목록 생성"""
        # 의학 지식베이스에서 관련 진단 검색
        candidates = await self.medical_kb.search(
            symptoms=[s.name for s in symptoms]
        )

        # LLM으로 확률 추정
        differential = await self.llm.analyze(
            symptoms=symptoms,
            history=history,
            demographics=demographics,
            candidates=candidates,
            prompt="""
            증상과 병력을 바탕으로 가능한 진단들의 확률을 추정하세요.

            각 진단에 대해:
            - 진단명
            - 확률 (%)
            - 부합하는 증상
            - 부합하지 않는 증상
            - 추가 확인 필요 사항

            가장 가능성 높은 5개 진단을 제시하세요.
            의료 전문가용이므로 정확한 의학 용어를 사용하세요.
            """
        )

        return [
            DifferentialDiagnosis(
                diagnosis=d.diagnosis,
                probability=d.probability,
                supporting_symptoms=d.supporting,
                opposing_symptoms=d.opposing,
                tests_needed=d.tests
            )
            for d in differential.diagnoses
        ]
```

### 4. Documentation Agent

```python
class DocumentationAgent:
    """
    진료 기록 자동 작성
    """
    async def generate_note(
        self,
        consultation: Consultation
    ) -> ClinicalNote:
        # SOAP 노트 형식으로 생성
        note = await self.llm.generate(
            consultation=consultation,
            template="SOAP",
            prompt="""
            진료 내용을 SOAP 형식의 의무기록으로 작성하세요.

            S (Subjective): 환자가 호소하는 증상
            O (Objective): 객관적 검사 소견, 활력징후
            A (Assessment): 진단 또는 감별 진단
            P (Plan): 치료 계획, 처방, 추적 관찰 계획

            의료 전문 용어를 정확히 사용하고,
            누락된 정보가 없도록 하세요.
            """
        )

        # ICD-10 코드 자동 매핑
        diagnosis_codes = await self.map_to_icd10(note.assessment)

        # 청구 코드 생성
        billing_codes = await self.generate_billing_codes(consultation)

        return ClinicalNote(
            patient_id=consultation.patient_id,
            provider_id=consultation.provider_id,
            date=consultation.date,
            subjective=note.subjective,
            objective=note.objective,
            assessment=note.assessment,
            plan=note.plan,
            icd10_codes=diagnosis_codes,
            billing_codes=billing_codes,
            created_at=datetime.now()
        )

    async def transcribe_consultation(
        self,
        audio_stream: AsyncGenerator
    ) -> Transcript:
        """진료 음성 실시간 전사"""
        transcript = []

        async for audio_chunk in audio_stream:
            text = await self.speech_to_text(audio_chunk)
            if text:
                # 화자 식별
                speaker = await self.identify_speaker(audio_chunk)

                # 의료 용어 보정
                corrected = await self.correct_medical_terms(text)

                transcript.append(TranscriptSegment(
                    speaker=speaker,
                    text=corrected,
                    timestamp=datetime.now()
                ))

        return Transcript(segments=transcript)
```

### 5. Follow-up Agent

```python
class FollowUpAgent:
    """
    치료 경과 모니터링 및 후속 조치
    """
    async def create_follow_up_plan(
        self,
        consultation: Consultation,
        treatment: TreatmentPlan
    ) -> FollowUpPlan:
        # 치료 계획에 따른 모니터링 항목 결정
        monitoring_items = await self.determine_monitoring(
            treatment, consultation.diagnosis
        )

        # 후속 일정 생성
        schedule = await self.generate_schedule(
            treatment_duration=treatment.duration,
            monitoring_items=monitoring_items
        )

        return FollowUpPlan(
            patient_id=consultation.patient_id,
            start_date=datetime.now(),
            monitoring_items=monitoring_items,
            schedule=schedule,
            alerts=self.configure_alerts(monitoring_items)
        )

    async def check_in(
        self,
        patient_id: str,
        follow_up: FollowUpPlan
    ) -> CheckInResult:
        """정기 체크인"""
        # 증상 변화 확인
        current_symptoms = await self.collect_current_symptoms(patient_id)

        # 약물 복용 순응도 확인
        adherence = await self.check_medication_adherence(patient_id)

        # 경과 분석
        analysis = await self.llm.analyze(
            original_symptoms=follow_up.baseline_symptoms,
            current_symptoms=current_symptoms,
            treatment_plan=follow_up.treatment,
            adherence=adherence,
            prompt="""
            환자의 경과를 분석하세요.

            분석 항목:
            1. 증상 호전/악화 여부
            2. 예상 경과와의 비교
            3. 약물 순응도 평가
            4. 부작용 징후
            5. 추가 조치 필요 여부

            의료진에게 보고할 주요 사항을 요약하세요.
            """
        )

        # 이상 징후 발견 시 알림
        if analysis.requires_attention:
            await self.alert_provider(
                patient_id,
                analysis.alert_reason
            )

        return CheckInResult(
            patient_id=patient_id,
            check_in_date=datetime.now(),
            symptom_trend=analysis.symptom_trend,
            adherence_score=adherence.score,
            recommendations=analysis.recommendations,
            requires_appointment=analysis.requires_attention
        )
```

## 모니터링

### 원격 진료 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("telemedicine")

# 진료 대기 시간
wait_time = meter.create_histogram(
    "telemedicine.wait_time",
    description="환자 대기 시간",
    unit="minutes"
)

# 진료 완료율
completion_rate = meter.create_gauge(
    "telemedicine.completion_rate",
    description="진료 완료율"
)

# AI 제안 채택률
ai_suggestion_adoption = meter.create_gauge(
    "telemedicine.ai_suggestion_adoption",
    description="AI 제안 의료진 채택률"
)
```

## 확장 포인트

1. **웨어러블 통합**: 스마트워치 등 웨어러블 기기 데이터 연동
2. **다국어 지원**: 실시간 통역 서비스
3. **정신건강 모듈**: 정신건강 선별검사 및 상담 연계
4. **만성질환 관리**: 당뇨, 고혈압 등 만성질환 특화 모니터링
