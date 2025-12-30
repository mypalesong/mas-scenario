---
sidebar_position: 1
---

# 게임 NPC 생태계

## 개요

자율적으로 행동하고, 플레이어와 상호작용하며, 서로 관계를 형성하는 지능형 NPC(Non-Player Character) 생태계입니다. 각 NPC가 독립적인 에이전트로 동작합니다.

## 사용자 스토리

### 시나리오: 동적 퀘스트 생성

> **플레이어 Alex**가 마을에 들어서자, 대장장이 NPC가 다가와 도움을 요청합니다.

1. **Perception Agent**가 플레이어의 등장과 현재 상태 감지
2. **Memory Agent**가 플레이어와의 과거 상호작용 회상
3. **Personality Agent**가 NPC의 성격에 맞는 반응 결정
4. **Quest Generator Agent**가 현재 게임 상태에 맞는 퀘스트 생성
5. **Dialogue Agent**가 자연스러운 대화 생성
6. **Relationship Agent**가 상호작용 후 호감도 업데이트
7. **World State Agent**가 퀘스트 결과를 월드에 반영

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Game Client                                   │
│                    (Three.js + Vue3)                                │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │   3D World   │ │  NPC Renderer  │ │     Dialogue UI           │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    WebSocket (Real-time)
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                      Game Server (FastAPI)                           │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │              World State Manager (Redis)                       │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    LangGraph NPC Orchestrator
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │           │               │               │           │
┌───▼───┐ ┌────▼────┐ ┌────────▼────────┐ ┌────▼────┐ ┌────▼────┐
│Percep-│ │ Memory  │ │  Personality    │ │Dialogue │ │Relation-│
│ tion  │ │  Agent  │ │     Agent       │ │  Agent  │ │  ship   │
└───────┘ └─────────┘ └─────────────────┘ └─────────┘ └─────────┘
    │           │               │               │           │
┌───▼───┐ ┌────▼────┐ ┌────────▼────────┐ ┌────▼────┐ ┌────▼────┐
│ Quest │ │Behavior │ │    Emotion      │ │Schedule │ │  World  │
│ Gen   │ │  Tree   │ │     Agent       │ │  Agent  │ │  State  │
└───────┘ └─────────┘ └─────────────────┘ └─────────┘ └─────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │   NPC   │            │  World  │            │  Event  │
   │   DB    │            │  Graph  │            │   Bus   │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Perception Agent

```python
class PerceptionAgent:
    """
    NPC의 감각 시스템 - 주변 환경과 엔티티 감지
    """
    def __init__(self, npc: NPC):
        self.npc = npc
        self.perception_range = npc.stats.perception * 10  # 미터

    async def perceive(
        self,
        world_state: WorldState
    ) -> Perception:
        visible_entities = []
        audible_events = []
        sensed_changes = []

        # 시야 내 엔티티 감지
        for entity in world_state.entities:
            if self.can_see(entity):
                visible_entities.append(PerceivedEntity(
                    entity=entity,
                    distance=self.distance_to(entity),
                    threat_level=self.assess_threat(entity),
                    interest_level=self.assess_interest(entity)
                ))

        # 소리 감지
        for event in world_state.recent_events:
            if event.has_sound and self.can_hear(event):
                audible_events.append(PerceivedEvent(
                    event=event,
                    direction=self.get_direction(event.location),
                    loudness=self.calculate_loudness(event)
                ))

        # 환경 변화 감지
        sensed_changes = self.detect_changes(
            current=world_state,
            previous=self.last_world_state
        )

        return Perception(
            timestamp=datetime.now(),
            visible_entities=visible_entities,
            audible_events=audible_events,
            sensed_changes=sensed_changes,
            context=self.analyze_context(visible_entities, audible_events)
        )

    def can_see(self, entity: Entity) -> bool:
        distance = self.distance_to(entity)
        if distance > self.perception_range:
            return False

        # 시야각 확인
        angle = self.angle_to(entity)
        if angle > self.npc.field_of_view / 2:
            return False

        # 장애물 확인 (Ray casting)
        return not self.is_blocked(entity)
```

### 2. Memory Agent

```python
class MemoryAgent:
    """
    NPC의 기억 시스템 - 과거 경험과 지식 관리
    """
    def __init__(self, npc: NPC):
        self.npc = npc
        self.short_term = ShortTermMemory(capacity=20)
        self.long_term = LongTermMemory(vector_store=ChromaDB())
        self.episodic = EpisodicMemory()  # 사건 기억
        self.semantic = SemanticMemory()   # 지식/사실

    async def remember(
        self,
        perception: Perception
    ) -> MemoryContext:
        # 현재 인식을 단기 기억에 저장
        self.short_term.add(perception)

        # 관련 장기 기억 검색
        relevant_memories = await self.long_term.search(
            query=perception.context,
            top_k=5
        )

        # 특정 엔티티에 대한 기억 조회
        entity_memories = {}
        for entity in perception.visible_entities:
            entity_memories[entity.id] = await self.get_entity_memories(entity)

        return MemoryContext(
            short_term=self.short_term.get_recent(10),
            relevant_long_term=relevant_memories,
            entity_memories=entity_memories,
            current_knowledge=self.semantic.get_relevant(perception.context)
        )

    async def get_entity_memories(self, entity: Entity) -> EntityMemory:
        # 이 엔티티와의 모든 상호작용 기억
        interactions = await self.episodic.get_interactions(entity.id)

        # 엔티티에 대해 알고 있는 정보
        known_facts = self.semantic.get_entity_facts(entity.id)

        # 감정적 기억
        emotional_memories = [
            m for m in interactions
            if m.emotional_intensity > 0.5
        ]

        return EntityMemory(
            entity_id=entity.id,
            first_met=interactions[0].timestamp if interactions else None,
            interaction_count=len(interactions),
            known_facts=known_facts,
            emotional_memories=emotional_memories,
            overall_sentiment=self.calculate_sentiment(interactions),
            trust_level=self.calculate_trust(interactions)
        )

    async def consolidate(self):
        """단기 기억을 장기 기억으로 변환 (게임 시간으로 밤에 실행)"""
        significant_memories = [
            m for m in self.short_term.items
            if m.significance > 0.7
        ]

        for memory in significant_memories:
            # 벡터 임베딩 생성
            embedding = await self.embed(memory)

            # 장기 기억에 저장
            await self.long_term.store(
                content=memory.content,
                embedding=embedding,
                metadata=memory.metadata
            )

            # 에피소드 기억 업데이트
            if memory.is_event:
                self.episodic.add_episode(memory)

            # 새로운 지식 추출
            facts = await self.extract_facts(memory)
            for fact in facts:
                self.semantic.add_fact(fact)

        # 단기 기억 정리
        self.short_term.decay()
```

### 3. Personality Agent

```python
class PersonalityAgent:
    """
    NPC의 성격 시스템 - OCEAN 모델 기반 의사결정
    """
    def __init__(self, npc: NPC, personality: PersonalityProfile):
        self.npc = npc
        # Big Five 성격 특성
        self.openness = personality.openness          # 개방성
        self.conscientiousness = personality.conscientiousness  # 성실성
        self.extraversion = personality.extraversion  # 외향성
        self.agreeableness = personality.agreeableness  # 친화성
        self.neuroticism = personality.neuroticism    # 신경증

        # 가치관과 동기
        self.values = personality.values
        self.motivations = personality.motivations

    async def decide_response(
        self,
        perception: Perception,
        memory: MemoryContext,
        current_emotion: EmotionState
    ) -> ResponseDecision:
        # 성격에 따른 반응 성향 계산
        response_tendency = self.calculate_tendency(
            perception, memory, current_emotion
        )

        # LLM으로 성격에 맞는 반응 생성
        response = await self.llm.generate(
            npc_profile=self.get_profile(),
            perception=perception,
            memory=memory,
            emotion=current_emotion,
            tendency=response_tendency,
            prompt=f"""
            당신은 {self.npc.name}입니다.

            성격 특성:
            - 개방성: {self.openness} (높으면 호기심, 창의적)
            - 성실성: {self.conscientiousness} (높으면 계획적, 신중)
            - 외향성: {self.extraversion} (높으면 사교적, 활동적)
            - 친화성: {self.agreeableness} (높으면 협조적, 친절)
            - 신경증: {self.neuroticism} (높으면 걱정, 감정적)

            현재 상황: {perception.context}
            과거 관계: {memory.get_relationship_summary()}
            현재 감정: {current_emotion}

            이 상황에서 당신의 성격에 맞는 반응을 결정하세요:
            1. 행동 유형 (approach/avoid/neutral/aggressive/friendly)
            2. 대화 의향 (0-1)
            3. 도움 의향 (0-1)
            4. 내적 생각
            """
        )

        return ResponseDecision(
            action_type=response.action_type,
            dialogue_willingness=response.dialogue_willingness,
            help_willingness=response.help_willingness,
            internal_thought=response.internal_thought,
            personality_influence=response_tendency
        )

    def calculate_tendency(
        self,
        perception: Perception,
        memory: MemoryContext,
        emotion: EmotionState
    ) -> ResponseTendency:
        # 외향성에 따른 접근 성향
        approach_tendency = self.extraversion * 0.5

        # 친화성에 따른 도움 성향
        help_tendency = self.agreeableness * 0.6

        # 기억에 따른 조정
        if memory.entity_memories:
            for entity_id, mem in memory.entity_memories.items():
                if mem.overall_sentiment > 0.5:
                    approach_tendency += 0.2
                    help_tendency += 0.1
                elif mem.overall_sentiment < -0.3:
                    approach_tendency -= 0.3

        # 감정에 따른 조정
        approach_tendency *= (1 + emotion.valence * 0.3)

        return ResponseTendency(
            approach=max(0, min(1, approach_tendency)),
            help=max(0, min(1, help_tendency)),
            talk=self.extraversion,
            caution=self.neuroticism
        )
```

### 4. Dialogue Agent

```python
class DialogueAgent:
    """
    NPC의 대화 시스템 - 자연스러운 대화 생성
    """
    def __init__(self, npc: NPC):
        self.npc = npc
        self.conversation_history = []
        self.dialogue_style = self.load_style(npc.personality)

    async def generate_dialogue(
        self,
        context: DialogueContext,
        player_input: Optional[str] = None
    ) -> DialogueResponse:
        # 대화 맥락 구성
        full_context = self.build_context(context, player_input)

        # LLM으로 대화 생성
        response = await self.llm.generate(
            system_prompt=f"""
            당신은 {self.npc.name}, {self.npc.occupation}입니다.

            말투: {self.dialogue_style.speech_pattern}
            어휘 수준: {self.dialogue_style.vocabulary_level}
            특징적인 표현: {self.dialogue_style.catchphrases}

            현재 상황:
            - 위치: {context.location}
            - 시간: {context.game_time}
            - 날씨: {context.weather}
            - 분위기: {context.mood}

            플레이어와의 관계:
            - 호감도: {context.relationship.affinity}
            - 신뢰도: {context.relationship.trust}
            - 만난 횟수: {context.relationship.interaction_count}

            NPC의 현재 상태:
            - 감정: {context.emotion}
            - 하고 있던 일: {context.current_activity}
            - 현재 목표: {context.current_goal}
            """,
            messages=[
                *self.conversation_history[-10:],  # 최근 10개 대화
                {"role": "user", "content": player_input or "(플레이어가 다가옴)"}
            ]
        )

        # 대화에서 액션 추출
        actions = self.extract_actions(response.content)

        # 감정 변화 추출
        emotion_change = self.extract_emotion_change(response.content)

        # 대화 기록 저장
        self.conversation_history.append({
            "role": "assistant",
            "content": response.content,
            "timestamp": datetime.now()
        })

        return DialogueResponse(
            text=response.content,
            emotion=emotion_change,
            actions=actions,
            should_continue=self.should_continue_conversation(response),
            suggested_responses=self.generate_player_options(response)
        )

    def generate_player_options(
        self,
        npc_response: str
    ) -> List[PlayerOption]:
        """플레이어에게 보여줄 선택지 생성"""
        options = []

        # 기본 선택지
        options.append(PlayerOption(
            text="더 자세히 말해주세요",
            tone="curious"
        ))

        options.append(PlayerOption(
            text="알겠어요",
            tone="neutral"
        ))

        # 맥락에 따른 선택지
        if "도움" in npc_response or "부탁" in npc_response:
            options.append(PlayerOption(
                text="도와드릴게요",
                tone="helpful",
                triggers_quest=True
            ))
            options.append(PlayerOption(
                text="지금은 바빠요",
                tone="dismissive"
            ))

        if self.npc.can_trade:
            options.append(PlayerOption(
                text="거래하고 싶어요",
                tone="business",
                opens_shop=True
            ))

        return options[:4]  # 최대 4개
```

### 5. Quest Generator Agent

```python
class QuestGeneratorAgent:
    """
    동적 퀘스트 생성 시스템
    """
    def __init__(self, world_state: WorldState):
        self.world_state = world_state
        self.active_quests = []
        self.completed_quests = []

    async def generate_quest(
        self,
        npc: NPC,
        player: Player,
        context: QuestContext
    ) -> Quest:
        # 현재 월드 상태에서 문제/기회 식별
        opportunities = await self.identify_opportunities(context)

        # NPC의 동기와 필요에 따른 퀘스트 유형 결정
        quest_type = self.determine_quest_type(npc, opportunities)

        # LLM으로 퀘스트 내용 생성
        quest_content = await self.llm.generate(
            npc_profile=npc.get_profile(),
            player_profile=player.get_profile(),
            opportunities=opportunities,
            quest_type=quest_type,
            world_state=self.world_state.get_summary(),
            prompt="""
            다음 조건에 맞는 퀘스트를 생성하세요:

            퀘스트 유형: {quest_type}
            NPC 동기: {npc.motivations}
            플레이어 레벨: {player.level}
            현재 월드 상황: {world_state}

            생성할 내용:
            1. 퀘스트 제목
            2. 배경 스토리 (왜 이 퀘스트가 필요한지)
            3. 목표 (구체적이고 측정 가능하게)
            4. 보상 (경험치, 아이템, 관계 변화)
            5. 난이도 (easy/medium/hard)
            6. 시간 제한 (있다면)
            7. 선택적 목표 (보너스)
            """
        )

        # 퀘스트 목표를 게임 시스템에 매핑
        objectives = self.map_objectives(quest_content.objectives)

        # 보상 계산
        rewards = self.calculate_rewards(
            player.level,
            quest_content.difficulty,
            objectives
        )

        quest = Quest(
            id=str(uuid.uuid4()),
            title=quest_content.title,
            description=quest_content.story,
            giver=npc,
            objectives=objectives,
            rewards=rewards,
            difficulty=quest_content.difficulty,
            time_limit=quest_content.time_limit,
            optional_objectives=quest_content.optional_objectives
        )

        # 월드 상태에 퀘스트 관련 변화 적용
        await self.apply_quest_to_world(quest)

        return quest

    async def identify_opportunities(
        self,
        context: QuestContext
    ) -> List[Opportunity]:
        opportunities = []

        # 몬스터 위협
        nearby_threats = await self.world_state.find_threats(
            center=context.location,
            radius=1000
        )
        for threat in nearby_threats:
            opportunities.append(Opportunity(
                type="eliminate",
                target=threat,
                urgency=threat.threat_level
            ))

        # 자원 부족
        shortages = await self.world_state.find_shortages(
            location=context.location
        )
        for shortage in shortages:
            opportunities.append(Opportunity(
                type="gather",
                target=shortage.resource,
                amount=shortage.needed,
                urgency=shortage.severity
            ))

        # 분쟁/갈등
        conflicts = await self.world_state.find_conflicts(
            location=context.location
        )
        for conflict in conflicts:
            opportunities.append(Opportunity(
                type="resolve",
                target=conflict,
                urgency=conflict.escalation_level
            ))

        return opportunities
```

## 기술 구현

### Three.js NPC 렌더링 및 상호작용

```typescript
// NPCRenderer.vue
<template>
  <div ref="container" class="game-world">
    <!-- 대화 UI -->
    <dialogue-overlay
      v-if="activeDialogue"
      :npc="activeDialogue.npc"
      :conversation="activeDialogue.conversation"
      :options="activeDialogue.options"
      @select="handleDialogueSelect"
      @close="closeDialogue"
    />

    <!-- 퀘스트 알림 -->
    <quest-notification
      v-if="newQuest"
      :quest="newQuest"
      @accept="acceptQuest"
      @decline="declineQuest"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader'

const container = ref<HTMLDivElement>()
const activeDialogue = ref<DialogueState | null>(null)
const newQuest = ref<Quest | null>(null)

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let npcs: Map<string, NPCObject> = new Map()
let ws: WebSocket

onMounted(() => {
  initScene()
  connectToGameServer()
  animate()
})

function initScene() {
  scene = new THREE.Scene()

  camera = new THREE.PerspectiveCamera(
    75,
    container.value!.clientWidth / container.value!.clientHeight,
    0.1,
    1000
  )

  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(container.value!.clientWidth, container.value!.clientHeight)
  renderer.shadowMap.enabled = true
  container.value!.appendChild(renderer.domElement)

  // 조명
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
  scene.add(ambientLight)

  const sunLight = new THREE.DirectionalLight(0xffffff, 0.8)
  sunLight.position.set(100, 100, 50)
  sunLight.castShadow = true
  scene.add(sunLight)
}

function connectToGameServer() {
  ws = new WebSocket('ws://localhost:8000/ws/game')

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)

    switch (message.type) {
      case 'npc_update':
        updateNPC(message.npc)
        break
      case 'npc_dialogue':
        handleDialogue(message)
        break
      case 'quest_offer':
        newQuest.value = message.quest
        break
      case 'world_event':
        handleWorldEvent(message.event)
        break
    }
  }
}

function updateNPC(npcData: NPCData) {
  let npcObject = npcs.get(npcData.id)

  if (!npcObject) {
    // 새 NPC 생성
    npcObject = createNPCObject(npcData)
    npcs.set(npcData.id, npcObject)
    scene.add(npcObject.group)
  }

  // 위치 업데이트 (부드러운 보간)
  animatePosition(npcObject, npcData.position)

  // 상태 업데이트
  updateNPCState(npcObject, npcData)
}

function createNPCObject(npcData: NPCData): NPCObject {
  const group = new THREE.Group()

  // 모델 로드
  const loader = new GLTFLoader()
  loader.load(npcData.modelUrl, (gltf) => {
    const model = gltf.scene
    model.scale.set(0.5, 0.5, 0.5)
    group.add(model)

    // 애니메이션 믹서
    const mixer = new THREE.AnimationMixer(model)
    const animations: { [key: string]: THREE.AnimationAction } = {}

    gltf.animations.forEach((clip) => {
      animations[clip.name] = mixer.clipAction(clip)
    })

    group.userData.mixer = mixer
    group.userData.animations = animations
  })

  // 이름 표시
  const nameSprite = createNameSprite(npcData.name)
  nameSprite.position.y = 2.5
  group.add(nameSprite)

  // 상태 표시 (퀘스트 마커 등)
  const statusIndicator = createStatusIndicator(npcData)
  statusIndicator.position.y = 3
  group.add(statusIndicator)

  // 상호작용 영역
  const interactionZone = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 3, 0.1, 16),
    new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.2
    })
  )
  interactionZone.visible = false
  group.add(interactionZone)

  return {
    id: npcData.id,
    group,
    data: npcData,
    interactionZone
  }
}

function updateNPCState(npcObject: NPCObject, npcData: NPCData) {
  const { group } = npcObject

  // 애니메이션 변경
  const mixer = group.userData.mixer as THREE.AnimationMixer
  const animations = group.userData.animations as { [key: string]: THREE.AnimationAction }

  if (npcData.currentAnimation && animations[npcData.currentAnimation]) {
    Object.values(animations).forEach(action => action.stop())
    animations[npcData.currentAnimation].play()
  }

  // 감정 표시 (이모티콘)
  if (npcData.emotion.intensity > 0.5) {
    showEmotionBubble(npcObject, npcData.emotion)
  }

  // 퀘스트 마커 업데이트
  updateQuestMarker(npcObject, npcData.hasQuest, npcData.questStatus)

  // 시선 방향 (플레이어를 바라보기)
  if (npcData.isLookingAtPlayer) {
    const playerPos = getPlayerPosition()
    group.lookAt(playerPos.x, group.position.y, playerPos.z)
  }
}

function handleDialogue(message: DialogueMessage) {
  const npcObject = npcs.get(message.npcId)

  if (npcObject) {
    // 대화 UI 표시
    activeDialogue.value = {
      npc: npcObject.data,
      conversation: message.dialogue,
      options: message.options
    }

    // NPC가 플레이어를 바라보도록
    const playerPos = getPlayerPosition()
    npcObject.group.lookAt(playerPos.x, npcObject.group.position.y, playerPos.z)

    // 대화 애니메이션
    playAnimation(npcObject, 'talking')
  }
}

async function handleDialogueSelect(option: DialogueOption) {
  ws.send(JSON.stringify({
    type: 'dialogue_response',
    npcId: activeDialogue.value!.npc.id,
    optionId: option.id,
    text: option.text
  }))
}

function showEmotionBubble(npcObject: NPCObject, emotion: EmotionState) {
  const emotionEmojis: { [key: string]: string } = {
    happy: '😊',
    sad: '😢',
    angry: '😠',
    surprised: '😲',
    fearful: '😨',
    grateful: '🙏'
  }

  const emoji = emotionEmojis[emotion.primary] || '💭'

  // 이모티콘 스프라이트 생성
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.font = '96px Arial'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(emoji, 64, 64)

  const texture = new THREE.CanvasTexture(canvas)
  const material = new THREE.SpriteMaterial({ map: texture })
  const sprite = new THREE.Sprite(material)
  sprite.position.set(0.5, 3.5, 0)
  sprite.scale.set(0.8, 0.8, 1)

  npcObject.group.add(sprite)

  // 3초 후 제거
  setTimeout(() => {
    npcObject.group.remove(sprite)
    material.dispose()
    texture.dispose()
  }, 3000)
}

function animate() {
  requestAnimationFrame(animate)

  // 애니메이션 믹서 업데이트
  const delta = clock.getDelta()
  npcs.forEach((npc) => {
    if (npc.group.userData.mixer) {
      npc.group.userData.mixer.update(delta)
    }
  })

  renderer.render(scene, camera)
}
</script>
```

## 모니터링

### NPC 시스템 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("npc_ecosystem")

# 활성 NPC 수
active_npcs = meter.create_gauge(
    "npc.active_count",
    description="현재 활성 NPC 수"
)

# 대화 처리 시간
dialogue_latency = meter.create_histogram(
    "npc.dialogue.latency",
    description="대화 생성 지연 시간",
    unit="ms"
)

# 퀘스트 생성률
quests_generated = meter.create_counter(
    "npc.quests.generated",
    description="생성된 퀘스트 수"
)
```

## 확장 포인트

1. **그룹 행동**: NPC 그룹의 집단 행동 시뮬레이션
2. **소문 시스템**: NPC 간 정보 전파 및 루머
3. **경제 시스템**: NPC 거래 및 가격 동적 조절
4. **계절/이벤트**: 시간에 따른 NPC 행동 변화
