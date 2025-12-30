---
sidebar_position: 2
---

# 협업 스토리텔링 플랫폼

## 개요

여러 사용자와 AI 에이전트가 함께 이야기를 만들어가는 인터랙티브 스토리텔링 플랫폼입니다.

## 사용자 스토리

### 시나리오: 멀티플레이어 스토리 협업

> **작가 그룹**이 판타지 세계관에서 각자 캐릭터를 맡아 이야기를 만들어갑니다.

1. **World Builder Agent**가 세계관 설정 및 일관성 유지
2. **Character Agent**가 각 캐릭터의 성격/동기에 맞는 행동 제안
3. **Plot Agent**가 스토리 아크 관리 및 전개 방향 제시
4. **Narrator Agent**가 장면 묘사 및 분위기 설정
5. **Consistency Agent**가 설정 오류 및 모순 감지
6. **Illustration Agent**가 핵심 장면 시각화
7. 사용자들은 3D 가상 공간에서 캐릭터로 상호작용

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                   Storytelling Interface                             │
│                  (Vue3 + Quasar + Three.js)                         │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │  Story View  │ │ Character Map  │ │   3D Scene Viewer          │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Input Panel  │ │ World Wiki     │ │   Timeline                 │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    WebSocket (Real-time Collaboration)
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                      FastAPI Story Server                            │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │              Collaboration Session Manager                     │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    LangGraph Story Orchestrator
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │           │               │               │           │
┌───▼───┐ ┌────▼────┐ ┌────────▼────────┐ ┌────▼────┐ ┌────▼────┐
│ World │ │Character│ │      Plot       │ │Narrator │ │Consis-  │
│Builder│ │  Agent  │ │     Agent       │ │  Agent  │ │ tency   │
└───────┘ └─────────┘ └─────────────────┘ └─────────┘ └─────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
         ┌────▼────┐       ┌───▼───┐       ┌─────▼─────┐
         │Illustra-│       │ Story │       │ Character │
         │tion     │       │  DB   │       │    DB     │
         └─────────┘       └───────┘       └───────────┘
```

## 에이전트 정의

### 1. World Builder Agent

```python
class WorldBuilderAgent:
    """
    세계관 구축 및 일관성 관리
    """
    def __init__(self, story_id: str):
        self.world = WorldState(story_id)
        self.lore_db = LoreDatabase()

    async def establish_world(
        self,
        initial_setting: WorldSetting
    ) -> WorldDefinition:
        # LLM으로 세계관 확장
        world_def = await self.llm.generate(
            setting=initial_setting,
            prompt="""
            다음 설정을 기반으로 풍부한 세계관을 구축하세요:

            1. 지리 (대륙, 국가, 주요 도시)
            2. 역사 (주요 사건, 시대 구분)
            3. 문화 (종족, 언어, 종교, 풍습)
            4. 마법/기술 체계
            5. 정치 구조
            6. 경제 시스템
            7. 주요 세력/조직

            각 요소가 서로 연결되고 일관성 있게 구성하세요.
            """
        )

        # 세계관 저장
        await self.lore_db.save(world_def)

        return world_def

    async def validate_action(
        self,
        action: StoryAction,
        context: StoryContext
    ) -> ValidationResult:
        """행동이 세계관 규칙에 맞는지 검증"""
        relevant_lore = await self.lore_db.search(
            query=action.description,
            context=context
        )

        validation = await self.llm.validate(
            action=action,
            world_rules=relevant_lore,
            current_state=self.world.current_state,
            prompt="""
            이 행동이 세계관 규칙과 일치하는지 검증하세요:

            행동: {action.description}
            관련 설정: {relevant_lore}

            검증 항목:
            1. 물리적 가능성
            2. 마법/기술 규칙 준수
            3. 문화적 적절성
            4. 시대적 일관성
            5. 지리적 가능성
            """
        )

        return ValidationResult(
            is_valid=validation.is_valid,
            issues=validation.issues,
            suggestions=validation.alternative_suggestions
        )
```

### 2. Character Agent

```python
class CharacterAgent:
    """
    캐릭터 행동 및 대화 생성
    """
    def __init__(self, character: Character):
        self.character = character
        self.personality = character.personality
        self.backstory = character.backstory
        self.relationships = character.relationships
        self.memory = CharacterMemory(character.id)

    async def suggest_action(
        self,
        situation: Situation,
        available_actions: List[ActionType]
    ) -> ActionSuggestion:
        # 캐릭터의 기억과 관계 고려
        relevant_memories = await self.memory.recall(situation)
        relationship_context = self.get_relationship_context(situation)

        suggestion = await self.llm.generate(
            character_profile=self.get_full_profile(),
            situation=situation,
            memories=relevant_memories,
            relationships=relationship_context,
            available_actions=available_actions,
            prompt=f"""
            당신은 {self.character.name}입니다.

            배경: {self.backstory.summary}
            성격: {self.personality.traits}
            현재 목표: {self.character.current_goals}
            현재 감정: {self.character.emotional_state}

            상황: {situation.description}

            이 상황에서 당신의 캐릭터가 가장 자연스럽게 취할 행동을 제안하세요.
            캐릭터의 성격, 과거 경험, 현재 감정 상태를 반영하세요.

            형식:
            - 행동 설명
            - 내적 독백 (캐릭터의 생각)
            - 대사 (있다면)
            - 감정 변화
            """
        )

        return ActionSuggestion(
            action=suggestion.action,
            dialogue=suggestion.dialogue,
            inner_thought=suggestion.inner_thought,
            emotion_change=suggestion.emotion_change,
            confidence=suggestion.confidence
        )

    async def respond_to_interaction(
        self,
        other_character: Character,
        interaction: Interaction
    ) -> CharacterResponse:
        # 관계 기반 반응
        relationship = self.relationships.get(other_character.id)

        response = await self.llm.generate(
            self_profile=self.get_full_profile(),
            other_profile=other_character.get_summary(),
            relationship=relationship,
            interaction=interaction,
            prompt=f"""
            {other_character.name}이(가) 당신에게 다음과 같이 행동했습니다:
            {interaction.description}

            당신({self.character.name})과 {other_character.name}의 관계:
            {relationship.summary if relationship else "처음 만남"}

            당신의 반응을 생성하세요:
            - 즉각적인 반응 (표정, 몸짓)
            - 대사
            - 내적 생각
            - 관계 변화 (신뢰/호감 등)
            """
        )

        # 기억 저장
        await self.memory.store(MemoryEntry(
            type="interaction",
            other_character=other_character.id,
            content=interaction,
            response=response,
            emotional_impact=response.emotional_impact
        ))

        return response
```

### 3. Plot Agent

```python
class PlotAgent:
    """
    스토리 아크 관리 및 플롯 전개
    """
    def __init__(self, story: Story):
        self.story = story
        self.story_structure = StoryStructure()
        self.tension_curve = TensionCurve()

    async def analyze_story_state(self) -> StoryAnalysis:
        """현재 스토리 상태 분석"""
        current_events = self.story.get_recent_events(20)

        analysis = await self.llm.analyze(
            events=current_events,
            characters=self.story.characters,
            structure=self.story_structure,
            prompt="""
            현재 스토리 상태를 분석하세요:

            1. 현재 스토리 단계 (도입/전개/위기/절정/결말)
            2. 주요 갈등 상태
            3. 캐릭터 아크 진행도
            4. 긴장도 수준
            5. 미해결 플롯 포인트
            6. 잠재적 문제점 (페이싱, 일관성 등)
            """
        )

        return StoryAnalysis(
            current_act=analysis.act,
            tension_level=analysis.tension,
            unresolved_plots=analysis.unresolved,
            character_arcs=analysis.character_arcs,
            pacing_issues=analysis.pacing_issues
        )

    async def suggest_plot_development(
        self,
        analysis: StoryAnalysis
    ) -> List[PlotSuggestion]:
        """다음 전개 방향 제안"""
        suggestions = await self.llm.generate(
            analysis=analysis,
            story_so_far=self.story.get_summary(),
            characters=self.story.characters,
            world=self.story.world,
            prompt="""
            스토리 분석을 바탕으로 3가지 가능한 전개 방향을 제안하세요.

            각 제안에 포함할 내용:
            1. 다음에 일어날 사건
            2. 영향받는 캐릭터
            3. 긴장도 변화
            4. 이 전개의 장점
            5. 잠재적 리스크

            다양한 장르적 선택지를 제시하세요:
            - 안전한 선택 (기대에 부합)
            - 서프라이즈 (예상치 못한 반전)
            - 캐릭터 중심 (관계/성장 포커스)
            """
        )

        return [
            PlotSuggestion(
                type=s.type,
                event=s.event,
                affected_characters=s.characters,
                tension_change=s.tension_change,
                pros=s.pros,
                cons=s.cons
            )
            for s in suggestions
        ]

    async def weave_narratives(
        self,
        character_actions: List[CharacterAction]
    ) -> WovenNarrative:
        """여러 캐릭터의 행동을 하나의 서사로 엮기"""
        narrative = await self.llm.generate(
            actions=character_actions,
            story_context=self.story.get_current_context(),
            prompt="""
            여러 캐릭터의 동시 행동을 하나의 일관된 서사로 엮으세요.

            각 캐릭터의 행동:
            {actions}

            요구사항:
            1. 시간적 흐름이 자연스럽게
            2. 각 캐릭터의 관점이 균형있게
            3. 긴장감과 리듬 유지
            4. 캐릭터 간 상호작용 연결
            """
        )

        return WovenNarrative(
            text=narrative.text,
            scene_breaks=narrative.scene_breaks,
            pov_shifts=narrative.pov_shifts
        )
```

### 4. Narrator Agent

```python
class NarratorAgent:
    """
    장면 묘사 및 서술 스타일 관리
    """
    def __init__(self, style: NarrativeStyle):
        self.style = style
        self.voice = style.voice  # 1인칭, 3인칭 등
        self.tone = style.tone    # 유머러스, 진지함 등

    async def describe_scene(
        self,
        scene: Scene,
        focus: Optional[Character] = None
    ) -> SceneDescription:
        description = await self.llm.generate(
            scene=scene,
            style=self.style,
            focus_character=focus,
            prompt=f"""
            다음 장면을 {self.style.name} 스타일로 묘사하세요.

            장면 정보:
            - 위치: {scene.location}
            - 시간: {scene.time_of_day}
            - 날씨/분위기: {scene.atmosphere}
            - 등장인물: {scene.characters}
            - 주요 사건: {scene.key_events}

            서술 스타일:
            - 시점: {self.voice}
            - 톤: {self.tone}
            - 문장 길이: {self.style.sentence_length}
            - 비유 사용: {self.style.use_metaphors}

            {"포커스 캐릭터: " + focus.name if focus else "전지적 시점"}

            오감을 활용한 생생한 묘사를 해주세요.
            """
        )

        return SceneDescription(
            text=description.text,
            sensory_details=description.sensory_details,
            mood=description.mood,
            pacing=description.pacing
        )

    async def transition(
        self,
        from_scene: Scene,
        to_scene: Scene,
        transition_type: str
    ) -> TransitionText:
        """장면 전환 서술"""
        transition = await self.llm.generate(
            from_scene=from_scene,
            to_scene=to_scene,
            transition_type=transition_type,
            prompt=f"""
            두 장면 사이의 {transition_type} 전환을 서술하세요.

            이전 장면: {from_scene.summary}
            다음 장면: {to_scene.summary}

            전환 유형:
            - cut: 즉각적 전환
            - fade: 부드러운 전환
            - flashback: 과거 회상
            - flashforward: 미래 장면
            - parallel: 동시 발생 장면

            전환이 자연스럽고 읽는 이의 흐름을 방해하지 않도록 하세요.
            """
        )

        return TransitionText(
            text=transition.text,
            time_skip=transition.time_skip
        )
```

## 기술 구현

### Three.js 인터랙티브 스토리 공간

```typescript
// StorySpace.vue
<template>
  <div class="story-space">
    <!-- 3D 스토리 공간 -->
    <div ref="sceneContainer" class="scene-container" />

    <!-- 스토리 텍스트 오버레이 -->
    <div class="story-overlay">
      <transition-group name="paragraph" tag="div">
        <p
          v-for="paragraph in visibleParagraphs"
          :key="paragraph.id"
          :class="['story-text', paragraph.type]"
        >
          {{ paragraph.text }}
        </p>
      </transition-group>
    </div>

    <!-- 캐릭터 입력 패널 -->
    <div class="input-panel" v-if="isMyTurn">
      <q-input
        v-model="actionInput"
        type="textarea"
        placeholder="캐릭터의 행동을 입력하세요..."
        filled
      />
      <div class="suggestions" v-if="suggestions.length">
        <q-chip
          v-for="suggestion in suggestions"
          :key="suggestion.id"
          clickable
          @click="useSuggestion(suggestion)"
        >
          {{ suggestion.summary }}
        </q-chip>
      </div>
      <q-btn color="primary" @click="submitAction">행동하기</q-btn>
    </div>

    <!-- 참여자 패널 -->
    <div class="participants-panel">
      <participant-card
        v-for="participant in participants"
        :key="participant.id"
        :participant="participant"
        :is-active="participant.id === activeParticipant"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import * as THREE from 'three'

const sceneContainer = ref<HTMLDivElement>()
const visibleParagraphs = ref<Paragraph[]>([])
const actionInput = ref('')
const suggestions = ref<ActionSuggestion[]>([])
const isMyTurn = ref(false)

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let currentSceneObjects: Map<string, THREE.Object3D> = new Map()

onMounted(() => {
  initScene()
  connectToStorySession()
})

function initScene() {
  scene = new THREE.Scene()

  camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000)
  camera.position.set(0, 5, 10)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setSize(sceneContainer.value!.clientWidth, sceneContainer.value!.clientHeight)
  renderer.setClearColor(0x000000, 0)
  sceneContainer.value!.appendChild(renderer.domElement)

  // 조명
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
  scene.add(ambientLight)

  animate()
}

function connectToStorySession() {
  const ws = new WebSocket('ws://localhost:8000/ws/story/session-id')

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)

    switch (message.type) {
      case 'story_update':
        handleStoryUpdate(message)
        break
      case 'scene_change':
        transitionToScene(message.scene)
        break
      case 'turn_change':
        handleTurnChange(message)
        break
      case 'suggestions':
        suggestions.value = message.suggestions
        break
    }
  }
}

function handleStoryUpdate(message: StoryUpdateMessage) {
  // 새로운 스토리 텍스트 추가
  const newParagraph: Paragraph = {
    id: message.id,
    text: message.text,
    type: message.paragraphType,  // narration, dialogue, action
    author: message.author
  }

  visibleParagraphs.value.push(newParagraph)

  // 스크롤 효과와 함께 표시
  animateParagraphEntry(newParagraph)

  // 3D 장면 업데이트
  if (message.sceneChanges) {
    applySceneChanges(message.sceneChanges)
  }
}

async function transitionToScene(newScene: SceneData) {
  // 페이드 아웃
  await fadeOut()

  // 현재 장면 정리
  clearCurrentScene()

  // 새 장면 구성
  await buildScene(newScene)

  // 페이드 인
  await fadeIn()
}

async function buildScene(sceneData: SceneData) {
  // 환경 설정
  setEnvironment(sceneData.environment)

  // 배경 오브젝트 배치
  for (const prop of sceneData.props) {
    const object = await loadProp(prop)
    scene.add(object)
    currentSceneObjects.set(prop.id, object)
  }

  // 캐릭터 배치
  for (const character of sceneData.characters) {
    const charModel = await loadCharacter(character)
    scene.add(charModel)
    currentSceneObjects.set(character.id, charModel)

    // 초기 애니메이션
    playCharacterAnimation(charModel, character.initialPose)
  }

  // 카메라 위치 설정
  setCameraPosition(sceneData.cameraSetup)
}

function setEnvironment(env: EnvironmentData) {
  // 하늘/배경
  if (env.skybox) {
    const loader = new THREE.CubeTextureLoader()
    const texture = loader.load(env.skybox)
    scene.background = texture
  } else if (env.backgroundColor) {
    scene.background = new THREE.Color(env.backgroundColor)
  }

  // 조명
  scene.children
    .filter(child => child instanceof THREE.Light)
    .forEach(light => scene.remove(light))

  for (const light of env.lights) {
    const lightObj = createLight(light)
    scene.add(lightObj)
  }

  // 안개/분위기
  if (env.fog) {
    scene.fog = new THREE.Fog(env.fog.color, env.fog.near, env.fog.far)
  }
}

async function submitAction() {
  const action = actionInput.value.trim()
  if (!action) return

  ws.send(JSON.stringify({
    type: 'character_action',
    characterId: myCharacterId,
    action: action
  }))

  actionInput.value = ''
  isMyTurn.value = false
}

function useSuggestion(suggestion: ActionSuggestion) {
  actionInput.value = suggestion.fullText
}

function handleTurnChange(message: TurnChangeMessage) {
  isMyTurn.value = message.activeParticipant === myUserId

  // 턴 변경 시 AI 제안 요청
  if (isMyTurn.value) {
    requestSuggestions()
  }
}

async function requestSuggestions() {
  ws.send(JSON.stringify({
    type: 'request_suggestions',
    characterId: myCharacterId,
    currentContext: getStoryContext()
  }))
}

function animate() {
  requestAnimationFrame(animate)

  // 캐릭터 애니메이션 업데이트
  currentSceneObjects.forEach((obj, id) => {
    if (obj.userData.mixer) {
      obj.userData.mixer.update(clock.getDelta())
    }
  })

  renderer.render(scene, camera)
}
</script>

<style scoped>
.story-space {
  position: relative;
  width: 100%;
  height: 100vh;
  background: linear-gradient(to bottom, #1a1a2e, #16213e);
}

.scene-container {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 60%;
}

.story-overlay {
  position: absolute;
  bottom: 200px;
  left: 50%;
  transform: translateX(-50%);
  width: 80%;
  max-height: 30%;
  overflow-y: auto;
  padding: 20px;
  background: rgba(0, 0, 0, 0.7);
  border-radius: 10px;
}

.story-text {
  margin: 10px 0;
  line-height: 1.8;
  font-size: 1.1em;
}

.story-text.dialogue {
  color: #e0e0e0;
  font-style: italic;
}

.story-text.narration {
  color: #b0b0b0;
}

.story-text.action {
  color: #ffd700;
}

.input-panel {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  width: 60%;
}

.paragraph-enter-active {
  transition: all 0.5s ease;
}

.paragraph-enter-from {
  opacity: 0;
  transform: translateY(20px);
}
</style>
```

## 모니터링

### 협업 스토리텔링 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("collaborative_story")

# 활성 세션
active_sessions = meter.create_gauge(
    "story.active_sessions",
    description="활성 스토리 세션 수"
)

# 참여자 상호작용
interactions = meter.create_counter(
    "story.interactions",
    description="스토리 상호작용 수"
)

# AI 제안 채택률
suggestion_adoption = meter.create_gauge(
    "story.suggestion_adoption_rate",
    description="AI 제안 채택률"
)
```

## 확장 포인트

1. **음성 입력**: 음성으로 캐릭터 대사 입력
2. **자동 삽화**: 핵심 장면 AI 이미지 생성
3. **분기 관리**: 스토리 분기점 및 대체 경로
4. **출판 기능**: 완성된 스토리 전자책 변환
