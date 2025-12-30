---
sidebar_position: 3
---

# 3D 월드 빌더

## 개요

자연어 명령과 AI 에이전트를 활용하여 3D 가상 세계를 설계하고 구축하는 인터랙티브 월드 빌더 플랫폼입니다.

## 사용자 스토리

### 시나리오: 자연어 기반 3D 환경 생성

> **게임 디자이너 김민재**가 "중세 유럽 스타일의 마을을 산 아래에 만들어줘. 마을 중앙에 광장과 분수대가 있고, 주변에 상점들이 있어"라고 요청합니다.

1. **Interpreter Agent**가 자연어 명령을 구조화된 월드 스펙으로 변환
2. **Layout Agent**가 지형과 건물 배치 계획 수립
3. **Architecture Agent**가 건물 스타일과 구조 결정
4. **Asset Agent**가 필요한 3D 에셋 검색/생성
5. **Placement Agent**가 오브젝트 배치 및 정렬
6. **Lighting Agent**가 조명 및 분위기 설정
7. **Refinement Agent**가 세부 사항 조정 및 품질 개선
8. 사용자가 Three.js 뷰어에서 결과를 확인하고 수정 요청

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                     World Builder Interface                          │
│                    (Vue3 + Quasar + Three.js)                       │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Command Input│ │   3D Viewport  │ │     Asset Library          │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │  Properties  │ │   Layer Panel  │ │     History/Undo           │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                      WebSocket / REST API
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                    FastAPI World Builder Server                      │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │                   Scene State Manager                          │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    LangGraph World Builder Orchestrator
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │           │               │               │           │
┌───▼───┐ ┌────▼────┐ ┌────────▼────────┐ ┌────▼────┐ ┌────▼────┐
│Inter- │ │ Layout  │ │  Architecture   │ │  Asset  │ │Placement│
│preter │ │  Agent  │ │     Agent       │ │  Agent  │ │  Agent  │
└───────┘ └─────────┘ └─────────────────┘ └─────────┘ └─────────┘
    │           │               │               │           │
┌───▼───┐ ┌────▼────┐ ┌────────▼────────┐ ┌────▼────┐
│Lighting│ │Refinement│ │    Terrain      │ │Procedural│
│ Agent │ │  Agent   │ │     Agent       │ │  Gen    │
└───────┘ └──────────┘ └─────────────────┘ └─────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │ Asset   │            │  Scene  │            │ Export  │
   │ Library │            │   DB    │            │ Engine  │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Interpreter Agent

```python
class InterpreterAgent:
    """
    자연어 명령을 구조화된 월드 스펙으로 변환
    """
    async def interpret(
        self,
        command: str,
        context: WorldContext
    ) -> WorldSpec:
        # LLM으로 명령 분석
        interpretation = await self.llm.analyze(
            command=command,
            current_world=context.current_state,
            available_assets=context.available_assets,
            prompt="""
            사용자의 3D 월드 생성 명령을 분석하세요.

            명령: {command}

            추출할 정보:
            1. 생성할 요소들 (건물, 지형, 오브젝트)
            2. 스타일/테마 (중세, 현대, 판타지 등)
            3. 공간 관계 (위치, 거리, 배치)
            4. 분위기/조명 (시간대, 날씨)
            5. 규모/크기
            6. 세부 요소
            7. 참조 관계 (기존 요소와의 관계)

            JSON 형식으로 출력하세요.
            """
        )

        # 구조화된 스펙 생성
        spec = WorldSpec(
            elements=[
                WorldElement(
                    type=e["type"],
                    style=e["style"],
                    position=e.get("position"),
                    size=e.get("size"),
                    properties=e.get("properties", {})
                )
                for e in interpretation.elements
            ],
            theme=interpretation.theme,
            atmosphere=Atmosphere(
                time_of_day=interpretation.time_of_day,
                weather=interpretation.weather,
                mood=interpretation.mood
            ),
            constraints=interpretation.constraints
        )

        return spec

    async def refine_with_feedback(
        self,
        original_spec: WorldSpec,
        feedback: str
    ) -> WorldSpec:
        """사용자 피드백으로 스펙 개선"""
        refinement = await self.llm.refine(
            original=original_spec,
            feedback=feedback,
            prompt="""
            원본 월드 스펙과 사용자 피드백을 바탕으로
            수정된 스펙을 생성하세요.

            원본: {original_spec}
            피드백: {feedback}

            변경사항을 명확히 표시하세요.
            """
        )

        return refinement.updated_spec
```

### 2. Layout Agent

```python
class LayoutAgent:
    """
    지형 및 건물 배치 계획
    """
    async def plan_layout(
        self,
        spec: WorldSpec,
        terrain: TerrainData
    ) -> LayoutPlan:
        # 지형 분석
        terrain_analysis = self.analyze_terrain(terrain)

        # LLM으로 배치 계획 생성
        layout = await self.llm.generate(
            spec=spec,
            terrain=terrain_analysis,
            prompt="""
            주어진 지형과 요구사항에 맞는 레이아웃을 계획하세요.

            고려사항:
            1. 지형 활용 (경사, 평지, 수역)
            2. 동선 계획 (도로, 경로)
            3. 공간 위계 (중심-주변)
            4. 시야선 (주요 건물 가시성)
            5. 기능적 그룹화 (주거, 상업, 공공)

            그리드 좌표와 함께 배치 계획을 제시하세요.
            """
        )

        # 배치 최적화
        optimized = self.optimize_layout(
            layout,
            terrain,
            constraints=spec.constraints
        )

        return LayoutPlan(
            zones=optimized.zones,
            roads=optimized.roads,
            building_plots=optimized.plots,
            open_spaces=optimized.open_spaces
        )

    def optimize_layout(
        self,
        layout: RawLayout,
        terrain: TerrainData,
        constraints: List[Constraint]
    ) -> OptimizedLayout:
        """물리적 제약과 미학적 원칙에 따른 최적화"""
        # 그리드 기반 최적화
        grid = self.create_grid(terrain.bounds)

        # 각 요소의 적합 위치 점수 계산
        for zone in layout.zones:
            zone.position = self.find_optimal_position(
                zone,
                grid,
                terrain,
                constraints
            )

        # 도로 네트워크 최적화
        roads = self.optimize_road_network(
            layout.zones,
            terrain.slope_map
        )

        # 시야선 검증
        self.validate_sightlines(layout.zones, layout.landmarks)

        return OptimizedLayout(
            zones=layout.zones,
            roads=roads,
            validation=self.validate(layout, terrain)
        )
```

### 3. Asset Agent

```python
class AssetAgent:
    """
    3D 에셋 검색 및 생성
    """
    def __init__(self):
        self.asset_library = AssetLibrary()
        self.procedural_generator = ProceduralGenerator()

    async def get_assets(
        self,
        element: WorldElement
    ) -> List[Asset3D]:
        # 기존 에셋 검색
        matching_assets = await self.asset_library.search(
            type=element.type,
            style=element.style,
            tags=element.tags
        )

        if matching_assets:
            return self.rank_assets(matching_assets, element)

        # 적합한 에셋이 없으면 프로시저럴 생성
        generated = await self.generate_asset(element)
        return [generated]

    async def generate_asset(
        self,
        element: WorldElement
    ) -> Asset3D:
        """프로시저럴 에셋 생성"""
        if element.type == "building":
            return await self.generate_building(element)
        elif element.type == "vegetation":
            return await self.generate_vegetation(element)
        elif element.type == "prop":
            return await self.generate_prop(element)

    async def generate_building(
        self,
        element: WorldElement
    ) -> Asset3D:
        # LLM으로 건물 파라미터 결정
        params = await self.llm.generate(
            element=element,
            prompt="""
            다음 스타일의 건물 파라미터를 결정하세요:

            스타일: {element.style}
            용도: {element.properties.get('purpose')}

            파라미터:
            - 층수
            - 지붕 유형 (평지붕, 경사지붕, 첨탑)
            - 창문 스타일
            - 문 스타일
            - 외벽 재질
            - 장식 요소
            """
        )

        # 프로시저럴 건물 생성
        building = self.procedural_generator.generate_building(
            style=element.style,
            floors=params.floors,
            roof_type=params.roof_type,
            window_style=params.window_style,
            materials=params.materials,
            decorations=params.decorations
        )

        return Asset3D(
            mesh=building.mesh,
            materials=building.materials,
            metadata=BuildingMetadata(
                style=element.style,
                params=params
            )
        )
```

### 4. Placement Agent

```python
class PlacementAgent:
    """
    오브젝트 배치 및 정렬
    """
    async def place_objects(
        self,
        layout: LayoutPlan,
        assets: Dict[str, List[Asset3D]]
    ) -> PlacementResult:
        placed_objects = []

        for zone in layout.zones:
            zone_objects = await self.populate_zone(zone, assets)
            placed_objects.extend(zone_objects)

        # 도로 배치
        road_objects = await self.place_roads(layout.roads)
        placed_objects.extend(road_objects)

        # 세부 오브젝트 배치 (가로등, 벤치 등)
        detail_objects = await self.place_details(layout, assets)
        placed_objects.extend(detail_objects)

        # 충돌 검사 및 조정
        placed_objects = self.resolve_collisions(placed_objects)

        return PlacementResult(
            objects=placed_objects,
            statistics=self.calculate_statistics(placed_objects)
        )

    async def populate_zone(
        self,
        zone: Zone,
        assets: Dict[str, List[Asset3D]]
    ) -> List[PlacedObject]:
        objects = []

        for plot in zone.plots:
            # 플롯에 맞는 에셋 선택
            suitable_assets = self.filter_by_size(
                assets[zone.type],
                plot.size
            )

            if not suitable_assets:
                continue

            # 가장 적합한 에셋 선택
            selected = self.select_best_fit(suitable_assets, plot)

            # 배치 변환 계산
            transform = self.calculate_transform(
                asset=selected,
                plot=plot,
                facing=zone.facing_direction
            )

            objects.append(PlacedObject(
                asset=selected,
                position=transform.position,
                rotation=transform.rotation,
                scale=transform.scale
            ))

        return objects

    def resolve_collisions(
        self,
        objects: List[PlacedObject]
    ) -> List[PlacedObject]:
        """오브젝트 간 충돌 해결"""
        # 공간 분할 구조 생성 (옥트리)
        octree = Octree(objects)

        for obj in objects:
            collisions = octree.query(obj.bounds)

            if collisions:
                # 충돌 오브젝트 조정
                obj.position = self.find_non_colliding_position(
                    obj,
                    collisions,
                    octree
                )

        return objects
```

### 5. Lighting Agent

```python
class LightingAgent:
    """
    조명 및 분위기 설정
    """
    async def setup_lighting(
        self,
        scene: WorldScene,
        atmosphere: Atmosphere
    ) -> LightingSetup:
        # 시간대에 따른 기본 조명
        sun_config = self.calculate_sun_position(atmosphere.time_of_day)

        # 날씨에 따른 조명 조정
        weather_modifiers = self.get_weather_modifiers(atmosphere.weather)

        # LLM으로 분위기 조명 추천
        mood_lighting = await self.llm.suggest(
            scene_description=scene.get_summary(),
            atmosphere=atmosphere,
            prompt="""
            다음 장면에 맞는 조명을 설계하세요:

            장면: {scene_description}
            시간: {atmosphere.time_of_day}
            날씨: {atmosphere.weather}
            분위기: {atmosphere.mood}

            설계할 요소:
            1. 주광원 (태양/달) 설정
            2. 환경광 색상 및 강도
            3. 포인트 라이트 위치 (실내, 가로등 등)
            4. 그림자 설정
            5. 안개/볼류메트릭 효과
            6. 색보정 (색온도, 채도)
            """
        )

        return LightingSetup(
            sun=SunLight(
                direction=sun_config.direction,
                color=self.apply_modifiers(sun_config.color, weather_modifiers),
                intensity=sun_config.intensity * weather_modifiers.intensity
            ),
            ambient=AmbientLight(
                color=mood_lighting.ambient_color,
                intensity=mood_lighting.ambient_intensity
            ),
            point_lights=mood_lighting.point_lights,
            fog=FogConfig(
                enabled=atmosphere.weather in ["foggy", "misty"],
                color=mood_lighting.fog_color,
                density=mood_lighting.fog_density
            ),
            post_processing=PostProcessing(
                color_grading=mood_lighting.color_grading,
                bloom=mood_lighting.bloom_settings
            )
        )
```

## 기술 구현

### Three.js 월드 빌더 뷰포트

```typescript
// WorldBuilder.vue
<template>
  <div class="world-builder">
    <!-- 명령 입력 -->
    <div class="command-input">
      <q-input
        v-model="command"
        placeholder="월드 생성 명령을 입력하세요..."
        filled
        @keyup.enter="executeCommand"
      >
        <template v-slot:append>
          <q-btn round flat icon="send" @click="executeCommand" />
          <q-btn round flat icon="mic" @click="startVoiceInput" />
        </template>
      </q-input>
    </div>

    <!-- 3D 뷰포트 -->
    <div ref="viewport" class="viewport" />

    <!-- 도구 패널 -->
    <div class="tool-panel">
      <q-btn-group>
        <q-btn icon="pan_tool" @click="setTool('select')" />
        <q-btn icon="open_with" @click="setTool('move')" />
        <q-btn icon="rotate_right" @click="setTool('rotate')" />
        <q-btn icon="aspect_ratio" @click="setTool('scale')" />
      </q-btn-group>
    </div>

    <!-- 레이어 패널 -->
    <div class="layer-panel">
      <q-list>
        <q-item
          v-for="layer in layers"
          :key="layer.id"
          clickable
          @click="selectLayer(layer)"
        >
          <q-item-section avatar>
            <q-checkbox v-model="layer.visible" />
          </q-item-section>
          <q-item-section>{{ layer.name }}</q-item-section>
        </q-item>
      </q-list>
    </div>

    <!-- 속성 패널 -->
    <property-panel
      v-if="selectedObject"
      :object="selectedObject"
      @update="updateObjectProperty"
    />

    <!-- 생성 진행 상황 -->
    <generation-progress
      v-if="isGenerating"
      :steps="generationSteps"
      :current-step="currentStep"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass'

const viewport = ref<HTMLDivElement>()
const command = ref('')
const selectedObject = ref<WorldObject | null>(null)
const isGenerating = ref(false)
const generationSteps = ref<GenerationStep[]>([])
const currentStep = ref(0)

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let controls: OrbitControls
let transformControls: TransformControls
let composer: EffectComposer
let worldObjects: Map<string, THREE.Object3D> = new Map()

onMounted(() => {
  initScene()
  initControls()
  initPostProcessing()
  animate()
})

function initScene() {
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x87ceeb)

  camera = new THREE.PerspectiveCamera(
    60,
    viewport.value!.clientWidth / viewport.value!.clientHeight,
    0.1,
    10000
  )
  camera.position.set(50, 30, 50)

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  })
  renderer.setSize(viewport.value!.clientWidth, viewport.value!.clientHeight)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  viewport.value!.appendChild(renderer.domElement)

  // 기본 조명
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.4)
  scene.add(ambientLight)

  const sunLight = new THREE.DirectionalLight(0xffffff, 1)
  sunLight.position.set(100, 100, 50)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.width = 2048
  sunLight.shadow.mapSize.height = 2048
  sunLight.shadow.camera.near = 0.5
  sunLight.shadow.camera.far = 500
  scene.add(sunLight)

  // 그리드 헬퍼
  const gridHelper = new THREE.GridHelper(200, 40, 0x444444, 0x888888)
  scene.add(gridHelper)
}

function initControls() {
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.05

  transformControls = new TransformControls(camera, renderer.domElement)
  transformControls.addEventListener('dragging-changed', (event) => {
    controls.enabled = !event.value
  })
  scene.add(transformControls)
}

function initPostProcessing() {
  composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.5,
    0.4,
    0.85
  )
  composer.addPass(bloomPass)
}

async function executeCommand() {
  if (!command.value.trim()) return

  isGenerating.value = true
  generationSteps.value = [
    { name: '명령 분석', status: 'pending' },
    { name: '레이아웃 계획', status: 'pending' },
    { name: '에셋 준비', status: 'pending' },
    { name: '오브젝트 배치', status: 'pending' },
    { name: '조명 설정', status: 'pending' },
    { name: '최종 조정', status: 'pending' }
  ]

  const ws = new WebSocket('ws://localhost:8000/ws/world-builder')

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)

    switch (message.type) {
      case 'step_start':
        generationSteps.value[message.stepIndex].status = 'in_progress'
        currentStep.value = message.stepIndex
        break

      case 'step_complete':
        generationSteps.value[message.stepIndex].status = 'completed'
        break

      case 'object_placed':
        addObjectToScene(message.object)
        break

      case 'lighting_update':
        updateLighting(message.lighting)
        break

      case 'generation_complete':
        isGenerating.value = false
        command.value = ''
        break
    }
  }

  ws.onopen = () => {
    ws.send(JSON.stringify({
      type: 'generate',
      command: command.value,
      currentScene: getSceneState()
    }))
  }
}

function addObjectToScene(objectData: WorldObjectData) {
  const loader = new THREE.GLTFLoader()

  // 지오메트리 생성 (프로시저럴 또는 로드)
  if (objectData.meshData) {
    const geometry = createGeometryFromData(objectData.meshData)
    const material = createMaterialFromData(objectData.materialData)
    const mesh = new THREE.Mesh(geometry, material)

    applyTransform(mesh, objectData.transform)

    if (objectData.castShadow) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }

    scene.add(mesh)
    worldObjects.set(objectData.id, mesh)
  } else if (objectData.modelUrl) {
    loader.load(objectData.modelUrl, (gltf) => {
      const model = gltf.scene
      applyTransform(model, objectData.transform)
      scene.add(model)
      worldObjects.set(objectData.id, model)
    })
  }
}

function updateLighting(lightingData: LightingData) {
  // 태양 조명 업데이트
  const sunLight = scene.children.find(
    c => c instanceof THREE.DirectionalLight
  ) as THREE.DirectionalLight

  if (sunLight && lightingData.sun) {
    sunLight.position.copy(lightingData.sun.position)
    sunLight.color.setHex(lightingData.sun.color)
    sunLight.intensity = lightingData.sun.intensity
  }

  // 환경광 업데이트
  const ambientLight = scene.children.find(
    c => c instanceof THREE.AmbientLight
  ) as THREE.AmbientLight

  if (ambientLight && lightingData.ambient) {
    ambientLight.color.setHex(lightingData.ambient.color)
    ambientLight.intensity = lightingData.ambient.intensity
  }

  // 안개
  if (lightingData.fog) {
    scene.fog = new THREE.Fog(
      lightingData.fog.color,
      lightingData.fog.near,
      lightingData.fog.far
    )
  } else {
    scene.fog = null
  }

  // 배경색
  if (lightingData.backgroundColor) {
    scene.background = new THREE.Color(lightingData.backgroundColor)
  }
}

function selectObject(event: MouseEvent) {
  const raycaster = new THREE.Raycaster()
  const mouse = new THREE.Vector2(
    (event.clientX / viewport.value!.clientWidth) * 2 - 1,
    -(event.clientY / viewport.value!.clientHeight) * 2 + 1
  )

  raycaster.setFromCamera(mouse, camera)
  const intersects = raycaster.intersectObjects(
    Array.from(worldObjects.values()),
    true
  )

  if (intersects.length > 0) {
    const selected = intersects[0].object
    selectedObject.value = getWorldObjectData(selected)
    transformControls.attach(selected)
  } else {
    selectedObject.value = null
    transformControls.detach()
  }
}

function animate() {
  requestAnimationFrame(animate)
  controls.update()
  composer.render()
}
</script>

<style scoped>
.world-builder {
  position: relative;
  width: 100%;
  height: 100vh;
  display: flex;
}

.viewport {
  flex: 1;
  height: 100%;
}

.command-input {
  position: absolute;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  width: 50%;
  z-index: 100;
}

.tool-panel {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 100;
}

.layer-panel {
  position: absolute;
  right: 20px;
  top: 80px;
  width: 200px;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  z-index: 100;
}
</style>
```

## 모니터링

### 월드 빌더 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("world_builder")

# 생성된 오브젝트
objects_generated = meter.create_counter(
    "world.objects_generated",
    description="생성된 3D 오브젝트 수"
)

# 렌더링 성능
frame_time = meter.create_histogram(
    "world.frame_time",
    description="프레임 렌더링 시간",
    unit="ms"
)

# 명령 처리 시간
command_latency = meter.create_histogram(
    "world.command_latency",
    description="명령 처리 시간",
    unit="seconds"
)
```

## 확장 포인트

1. **VR 편집**: VR 헤드셋에서 직접 월드 편집
2. **협업 모드**: 실시간 멀티유저 협업 편집
3. **에셋 마켓**: 커뮤니티 에셋 공유
4. **게임 엔진 내보내기**: Unity/Unreal 형식 내보내기
