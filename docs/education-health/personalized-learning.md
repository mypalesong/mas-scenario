---
sidebar_position: 1
---

# 개인화 학습 시스템

## 개요

학습자의 수준, 학습 스타일, 목표에 맞춰 커리큘럼을 동적으로 조정하고 맞춤형 콘텐츠를 제공하는 멀티 에이전트 적응형 학습 플랫폼입니다.

## 사용자 스토리

### 시나리오: 적응형 프로그래밍 학습

> **학습자 이준서**가 Python 프로그래밍을 배우기 시작합니다.

1. **Assessment Agent**가 진단 평가로 현재 수준 파악
2. **Curriculum Agent**가 맞춤형 학습 경로 설계
3. **Content Agent**가 학습 스타일에 맞는 콘텐츠 선택
4. **Tutor Agent**가 1:1 튜터링 및 질문 응답
5. **Practice Agent**가 적절한 난이도의 연습 문제 생성
6. **Feedback Agent**가 코드 리뷰 및 개선 제안
7. **Progress Agent**가 학습 진행 상황 추적 및 동기부여
8. **Intervention Agent**가 어려움 감지 시 개입

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Learning Platform UI                             │
│                    (Vue3 + Quasar + Three.js)                       │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │  Lesson View │ │   Code Editor  │ │     Progress Dashboard     │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │   Chat Tutor │ │   Exercises    │ │     Achievement/Badge      │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    FastAPI Learning Server
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                   LangGraph Learning Orchestrator                    │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Assess-  │   │Curriculum│   │ Content │   │  Tutor  │
    │ment     │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Practice │   │Feedback │   │Progress │   │Interven-│
    │  Agent  │   │  Agent  │   │  Agent  │   │ tion    │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │ Learner │            │ Content │            │Knowledge│
   │ Profile │            │   DB    │            │  Graph  │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Assessment Agent

```python
class AssessmentAgent:
    """
    학습자 수준 평가 및 지식 상태 진단
    """
    async def diagnose(
        self,
        learner: Learner,
        domain: str
    ) -> DiagnosticResult:
        # 적응형 테스트 실행
        test_result = await self.run_adaptive_test(learner, domain)

        # 지식 컴포넌트별 숙달도 추정
        mastery = await self.estimate_mastery(
            learner_id=learner.id,
            responses=test_result.responses,
            domain=domain
        )

        # 학습 스타일 분석
        learning_style = await self.analyze_learning_style(learner)

        # LLM으로 종합 분석
        analysis = await self.llm.analyze(
            test_result=test_result,
            mastery=mastery,
            learning_style=learning_style,
            prompt="""
            학습자 진단 결과를 분석하세요:

            1. 강점 영역
            2. 개선 필요 영역
            3. 선행 지식 갭
            4. 학습 스타일 특성
            5. 권장 학습 접근법
            """
        )

        return DiagnosticResult(
            learner_id=learner.id,
            domain=domain,
            overall_level=test_result.estimated_level,
            mastery_map=mastery,
            learning_style=learning_style,
            strengths=analysis.strengths,
            gaps=analysis.gaps,
            recommendations=analysis.recommendations
        )

    async def run_adaptive_test(
        self,
        learner: Learner,
        domain: str
    ) -> AdaptiveTestResult:
        """IRT 기반 적응형 테스트"""
        responses = []
        current_ability = 0.0  # 초기 능력 추정치

        for _ in range(20):  # 최대 20문제
            # 현재 능력에 맞는 문제 선택
            question = await self.select_question(
                domain=domain,
                target_difficulty=current_ability,
                used_questions=[r.question_id for r in responses]
            )

            # 답변 수집
            answer = await self.collect_answer(learner.id, question)

            # IRT로 능력 업데이트
            current_ability = self.update_ability_estimate(
                current_ability,
                question.difficulty,
                answer.is_correct
            )

            responses.append(QuestionResponse(
                question_id=question.id,
                answer=answer,
                ability_estimate=current_ability
            ))

            # 수렴 확인
            if self.has_converged(responses):
                break

        return AdaptiveTestResult(
            responses=responses,
            estimated_level=current_ability,
            confidence=self.calculate_confidence(responses)
        )
```

### 2. Curriculum Agent

```python
class CurriculumAgent:
    """
    맞춤형 학습 경로 설계
    """
    def __init__(self):
        self.knowledge_graph = KnowledgeGraph()

    async def design_curriculum(
        self,
        learner: Learner,
        diagnostic: DiagnosticResult,
        goals: List[LearningGoal]
    ) -> Curriculum:
        # 목표 달성에 필요한 지식 컴포넌트 식별
        required_components = await self.identify_requirements(goals)

        # 현재 숙달 상태와 비교하여 학습 필요 항목 결정
        learning_items = self.determine_learning_items(
            required=required_components,
            current_mastery=diagnostic.mastery_map
        )

        # 선수 관계에 따른 순서 결정
        ordered_items = self.topological_sort(
            learning_items,
            self.knowledge_graph.get_prerequisites
        )

        # LLM으로 커리큘럼 구조화
        curriculum = await self.llm.structure(
            learning_items=ordered_items,
            learner_profile=learner.profile,
            diagnostic=diagnostic,
            prompt="""
            학습 항목들을 효과적인 커리큘럼으로 구조화하세요:

            고려사항:
            1. 학습자의 강점 활용
            2. 점진적 난이도 증가
            3. 복습 주기 (간격 반복)
            4. 실습 프로젝트 배치
            5. 마일스톤 설정

            각 모듈에 예상 학습 시간과 평가 방법을 포함하세요.
            """
        )

        return Curriculum(
            learner_id=learner.id,
            goals=goals,
            modules=curriculum.modules,
            total_duration=curriculum.total_duration,
            milestones=curriculum.milestones
        )

    async def adapt_curriculum(
        self,
        curriculum: Curriculum,
        progress: LearningProgress,
        performance: PerformanceMetrics
    ) -> Curriculum:
        """진행 상황에 따른 커리큘럼 적응"""
        adaptations = []

        # 느린 진행 감지
        if performance.pace < 0.8:  # 예상보다 느림
            adaptations.append(Adaptation(
                type="add_scaffolding",
                target=self.identify_struggle_areas(progress),
                reason="학습 속도가 예상보다 느림"
            ))

        # 빠른 진행 감지
        if performance.pace > 1.2:  # 예상보다 빠름
            adaptations.append(Adaptation(
                type="accelerate",
                target=self.identify_mastered_areas(progress),
                reason="이미 숙달된 내용"
            ))

        # 특정 개념 어려움
        struggling_concepts = self.detect_struggling(progress)
        if struggling_concepts:
            adaptations.append(Adaptation(
                type="add_remediation",
                target=struggling_concepts,
                reason="반복적 오류 패턴"
            ))

        if adaptations:
            curriculum = await self.apply_adaptations(
                curriculum, adaptations
            )

        return curriculum
```

### 3. Tutor Agent

```python
class TutorAgent:
    """
    1:1 튜터링 및 질문 응답
    """
    def __init__(self, learner: Learner):
        self.learner = learner
        self.context = TutorContext()
        self.teaching_style = self.determine_style(learner.learning_style)

    async def respond_to_question(
        self,
        question: str,
        context: LessonContext
    ) -> TutorResponse:
        # 질문 유형 분류
        question_type = await self.classify_question(question)

        # 학습자의 현재 이해 수준 파악
        understanding = await self.assess_understanding(
            self.learner,
            context.current_topic
        )

        # 맥락에 맞는 응답 생성
        response = await self.llm.generate(
            question=question,
            question_type=question_type,
            learner_level=understanding.level,
            teaching_style=self.teaching_style,
            current_lesson=context,
            prompt=f"""
            학습자의 질문에 튜터로서 응답하세요.

            학습자 수준: {understanding.level}
            학습 스타일: {self.teaching_style}
            현재 학습 중인 내용: {context.current_topic}

            질문: {question}

            응답 가이드라인:
            1. 소크라테스식 질문법 활용 (바로 답을 주지 말고 생각 유도)
            2. 학습자 수준에 맞는 언어 사용
            3. 구체적 예시 포함
            4. 관련 개념 연결
            5. 이해 확인 질문으로 마무리

            학습자가 스스로 깨달음을 얻도록 도와주세요.
            """
        )

        # 후속 자료 추천
        resources = await self.recommend_resources(
            question, context.current_topic
        )

        return TutorResponse(
            answer=response.answer,
            guiding_questions=response.guiding_questions,
            examples=response.examples,
            resources=resources,
            follow_up_prompt=response.follow_up
        )

    async def provide_hint(
        self,
        problem: Problem,
        learner_attempt: str,
        hint_level: int
    ) -> Hint:
        """단계적 힌트 제공"""
        hints_given = problem.hints_requested

        hint = await self.llm.generate(
            problem=problem,
            learner_attempt=learner_attempt,
            hint_level=hint_level,
            previous_hints=hints_given,
            prompt=f"""
            문제에 대한 {hint_level}단계 힌트를 제공하세요.

            힌트 수준:
            - 1단계: 접근 방향만 제시
            - 2단계: 핵심 개념 상기
            - 3단계: 풀이 과정의 일부 제시
            - 4단계: 거의 정답에 가까운 힌트

            학습자의 시도: {learner_attempt}

            학습자가 스스로 해결할 수 있도록 최소한의 도움만 주세요.
            """
        )

        return Hint(
            level=hint_level,
            content=hint.content,
            next_step_available=hint_level < 4
        )
```

### 4. Practice Agent

```python
class PracticeAgent:
    """
    연습 문제 생성 및 관리
    """
    async def generate_exercise(
        self,
        learner: Learner,
        topic: str,
        mastery_level: float
    ) -> Exercise:
        # 적절한 난이도 계산 (Zone of Proximal Development)
        target_difficulty = self.calculate_zpd(mastery_level)

        # 문제 유형 선택 (다양성 고려)
        problem_type = self.select_problem_type(
            learner.recent_problems,
            topic
        )

        # LLM으로 문제 생성
        exercise = await self.llm.generate(
            topic=topic,
            difficulty=target_difficulty,
            problem_type=problem_type,
            learner_interests=learner.interests,
            prompt=f"""
            다음 주제에 대한 연습 문제를 생성하세요.

            주제: {topic}
            난이도: {target_difficulty} (0-1)
            문제 유형: {problem_type}

            요구사항:
            1. 명확한 문제 설명
            2. 필요한 입력/출력 예시
            3. 제약 조건
            4. 테스트 케이스 (숨김)
            5. 예상 풀이 시간
            6. 힌트 (숨김)

            학습자 관심사({learner.interests})를 반영한 실세계 시나리오로 만들어주세요.
            """
        )

        return Exercise(
            id=str(uuid.uuid4()),
            topic=topic,
            difficulty=target_difficulty,
            problem=exercise.problem,
            examples=exercise.examples,
            test_cases=exercise.test_cases,
            hints=exercise.hints,
            estimated_time=exercise.estimated_time
        )

    async def generate_spaced_review(
        self,
        learner: Learner
    ) -> List[ReviewItem]:
        """간격 반복 학습 문제 생성"""
        # SM-2 알고리즘으로 복습 필요 항목 선별
        due_items = await self.get_due_for_review(learner.id)

        review_items = []
        for item in due_items:
            # 이전과 다른 형태의 문제 생성
            exercise = await self.generate_exercise(
                learner,
                item.topic,
                item.last_mastery
            )

            review_items.append(ReviewItem(
                original_item=item,
                exercise=exercise,
                interval_days=item.current_interval
            ))

        return review_items
```

### 5. Feedback Agent

```python
class FeedbackAgent:
    """
    학습 결과에 대한 피드백 제공
    """
    async def review_code(
        self,
        code: str,
        problem: Problem,
        learner: Learner
    ) -> CodeReview:
        # 코드 실행 및 테스트
        execution_result = await self.execute_code(code, problem.test_cases)

        # 정적 분석
        static_analysis = await self.analyze_code(code)

        # LLM 기반 코드 리뷰
        review = await self.llm.review(
            code=code,
            problem=problem,
            execution_result=execution_result,
            learner_level=learner.current_level,
            prompt="""
            학습자의 코드를 리뷰하세요.

            리뷰 관점:
            1. 정확성 (테스트 통과 여부)
            2. 코드 스타일
            3. 효율성
            4. 가독성
            5. 학습 목표 달성 여부

            학습자 수준에 맞는 피드백을 제공하세요.
            - 잘한 점을 먼저 언급
            - 개선점은 구체적으로
            - 대안 제시
            - 격려의 말 포함
            """
        )

        # 학습 포인트 추출
        learning_points = self.extract_learning_points(review)

        return CodeReview(
            passed=execution_result.all_passed,
            test_results=execution_result.results,
            style_issues=static_analysis.issues,
            feedback=review.feedback,
            suggestions=review.suggestions,
            learning_points=learning_points,
            encouragement=review.encouragement
        )
```

## 기술 구현

### Vue3 학습 대시보드

```vue
<template>
  <q-page class="learning-dashboard">
    <!-- 학습 진행 상황 -->
    <div class="progress-section">
      <q-linear-progress
        :value="progress.overall"
        color="primary"
        size="25px"
        class="q-mb-md"
      >
        <div class="absolute-full flex flex-center">
          <q-badge color="white" text-color="primary">
            {{ Math.round(progress.overall * 100) }}%
          </q-badge>
        </div>
      </q-linear-progress>

      <!-- 스킬 레이더 차트 (Three.js) -->
      <skill-radar-chart :skills="learnerSkills" />
    </div>

    <!-- 현재 레슨 -->
    <div class="lesson-section">
      <lesson-viewer
        v-if="currentLesson"
        :lesson="currentLesson"
        @complete="onLessonComplete"
      />
    </div>

    <!-- AI 튜터 채팅 -->
    <div class="tutor-section">
      <q-card class="tutor-card">
        <q-card-section>
          <div class="text-h6">AI 튜터</div>
        </q-card-section>

        <q-card-section class="chat-messages">
          <div
            v-for="msg in tutorMessages"
            :key="msg.id"
            :class="['message', msg.role]"
          >
            <q-chat-message
              :name="msg.role === 'tutor' ? 'AI 튜터' : '나'"
              :text="[msg.content]"
              :sent="msg.role === 'learner'"
            />
          </div>
        </q-card-section>

        <q-card-actions>
          <q-input
            v-model="tutorInput"
            placeholder="질문을 입력하세요..."
            filled
            class="full-width"
            @keyup.enter="askTutor"
          >
            <template v-slot:append>
              <q-btn round flat icon="send" @click="askTutor" />
            </template>
          </q-input>
        </q-card-actions>
      </q-card>
    </div>

    <!-- 연습 문제 -->
    <div class="practice-section" v-if="currentExercise">
      <q-card>
        <q-card-section>
          <div class="text-h6">{{ currentExercise.title }}</div>
          <p>{{ currentExercise.description }}</p>
        </q-card-section>

        <q-card-section>
          <code-editor
            v-model="userCode"
            :language="currentExercise.language"
          />
        </q-card-section>

        <q-card-actions>
          <q-btn flat label="힌트" @click="requestHint" />
          <q-space />
          <q-btn color="primary" label="제출" @click="submitCode" />
        </q-card-actions>
      </q-card>

      <!-- 피드백 패널 -->
      <feedback-panel v-if="feedback" :feedback="feedback" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'

const progress = ref({ overall: 0 })
const learnerSkills = ref([])
const currentLesson = ref(null)
const currentExercise = ref(null)
const tutorMessages = ref([])
const tutorInput = ref('')
const userCode = ref('')
const feedback = ref(null)

let ws: WebSocket

onMounted(() => {
  connectToLearningServer()
  loadLearnerProgress()
})

function connectToLearningServer() {
  ws = new WebSocket('ws://localhost:8000/ws/learning')

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)

    switch (message.type) {
      case 'tutor_response':
        tutorMessages.value.push({
          id: Date.now(),
          role: 'tutor',
          content: message.response
        })
        break
      case 'exercise_feedback':
        feedback.value = message.feedback
        break
      case 'progress_update':
        progress.value = message.progress
        break
      case 'curriculum_adaptation':
        handleCurriculumChange(message.adaptation)
        break
    }
  }
}

async function askTutor() {
  if (!tutorInput.value.trim()) return

  tutorMessages.value.push({
    id: Date.now(),
    role: 'learner',
    content: tutorInput.value
  })

  ws.send(JSON.stringify({
    type: 'ask_tutor',
    question: tutorInput.value,
    context: {
      currentLesson: currentLesson.value?.id,
      currentExercise: currentExercise.value?.id
    }
  }))

  tutorInput.value = ''
}

async function submitCode() {
  ws.send(JSON.stringify({
    type: 'submit_code',
    exerciseId: currentExercise.value.id,
    code: userCode.value
  }))
}

async function requestHint() {
  ws.send(JSON.stringify({
    type: 'request_hint',
    exerciseId: currentExercise.value.id,
    currentCode: userCode.value
  }))
}
</script>
```

## 모니터링

### 학습 분석 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("personalized_learning")

# 학습 완료율
completion_rate = meter.create_gauge(
    "learning.completion_rate",
    description="학습 완료율"
)

# 평균 숙달 시간
mastery_time = meter.create_histogram(
    "learning.mastery_time",
    description="개념 숙달까지 평균 시간",
    unit="minutes"
)

# 튜터 상호작용
tutor_interactions = meter.create_counter(
    "learning.tutor_interactions",
    description="AI 튜터 상호작용 수"
)
```

## 확장 포인트

1. **협업 학습**: 학습자 간 페어 프로그래밍 매칭
2. **게이미피케이션**: 배지, 리더보드, 스트릭
3. **부모/교사 대시보드**: 학습 진행 모니터링
4. **오프라인 모드**: PWA로 오프라인 학습 지원
