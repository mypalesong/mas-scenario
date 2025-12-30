---
sidebar_position: 3
---

# 리서치 어시스턴트

## 개요

학술 논문, 특허, 기술 문서를 수집하고 분석하여 연구자를 지원하는 멀티 에이전트 리서치 플랫폼입니다.

## 사용자 스토리

### 시나리오: 문헌 조사 자동화

> **연구원 이서현**이 "최신 Transformer 아키텍처 개선 기법에 대한 문헌 조사"를 요청합니다.

1. **Query Agent**가 연구 질문을 분석하고 검색 전략 수립
2. **Search Agent**가 다양한 학술 DB에서 관련 논문 수집
3. **Filter Agent**가 관련성, 인용 수, 최신성으로 논문 필터링
4. **Reader Agent**가 각 논문의 핵심 내용 추출 및 요약
5. **Synthesis Agent**가 여러 논문의 findings를 종합 분석
6. **Citation Agent**가 인용 관계 분석 및 핵심 논문 식별
7. **Writer Agent**가 문헌 리뷰 보고서 초안 작성
8. 연구자가 3D 지식 그래프에서 인터랙티브하게 탐색

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Research Assistant UI                            │
│                  (Vue3 + Quasar + Three.js)                         │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Query Input  │ │  Paper List    │ │   Knowledge Graph (3D)     │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────┐ │
│  │ Summary View │ │ Citation Tree  │ │   Report Generator         │ │
│  └──────────────┘ └────────────────┘ └────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    FastAPI Research API
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                    LangGraph Research Orchestrator                   │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │  Query  │   │ Search  │   │ Filter  │   │ Reader  │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Synthesis│   │Citation │   │ Writer  │   │ Compare │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └──────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │ arXiv   │            │Semantic │            │ Google  │
   │   API   │            │ Scholar │            │ Scholar │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Query Agent

```python
class QueryAgent:
    """
    연구 질문을 분석하고 검색 전략 수립
    """
    async def analyze_query(
        self,
        research_question: str,
        context: Optional[ResearchContext] = None
    ) -> SearchStrategy:
        # LLM으로 연구 질문 분석
        analysis = await self.llm.analyze(
            question=research_question,
            context=context,
            prompt="""
            연구 질문을 분석하세요:

            1. 주요 개념/키워드 추출
            2. 연구 분야 식별
            3. 시간 범위 (최신성 요구)
            4. 포함/제외 기준
            5. 관련 동의어/대체어

            출력 형식:
            - primary_keywords: [...]
            - secondary_keywords: [...]
            - domains: [...]
            - date_range: {...}
            - inclusion_criteria: [...]
            - exclusion_criteria: [...]
            """
        )

        # 검색 쿼리 생성
        queries = self.generate_search_queries(analysis)

        return SearchStrategy(
            original_question=research_question,
            analysis=analysis,
            search_queries=queries,
            sources=self.select_sources(analysis.domains),
            expected_results=self.estimate_results(queries)
        )

    def generate_search_queries(
        self,
        analysis: QueryAnalysis
    ) -> List[SearchQuery]:
        queries = []

        # 기본 쿼리
        queries.append(SearchQuery(
            keywords=analysis.primary_keywords,
            operator="AND"
        ))

        # 확장 쿼리
        for primary in analysis.primary_keywords:
            for secondary in analysis.secondary_keywords:
                queries.append(SearchQuery(
                    keywords=[primary, secondary],
                    operator="AND"
                ))

        # 동의어 쿼리
        for keyword, synonyms in analysis.synonyms.items():
            queries.append(SearchQuery(
                keywords=[keyword] + synonyms,
                operator="OR"
            ))

        return queries
```

### 2. Search Agent

```python
class SearchAgent:
    """
    여러 학술 DB에서 논문 검색
    """
    def __init__(self):
        self.sources = {
            "arxiv": ArxivClient(),
            "semantic_scholar": SemanticScholarClient(),
            "pubmed": PubMedClient(),
            "ieee": IEEEClient(),
            "acm": ACMClient()
        }

    async def search(
        self,
        strategy: SearchStrategy
    ) -> List[Paper]:
        all_papers = []

        # 병렬 검색
        search_tasks = []
        for source_name in strategy.sources:
            source = self.sources.get(source_name)
            if source:
                for query in strategy.search_queries:
                    search_tasks.append(
                        self.search_source(source, query, strategy)
                    )

        results = await asyncio.gather(*search_tasks, return_exceptions=True)

        # 결과 병합 및 중복 제거
        seen_ids = set()
        for result in results:
            if isinstance(result, Exception):
                logger.warning(f"검색 오류: {result}")
                continue

            for paper in result:
                paper_id = self.get_canonical_id(paper)
                if paper_id not in seen_ids:
                    seen_ids.add(paper_id)
                    all_papers.append(paper)

        return all_papers

    async def search_source(
        self,
        source: PaperSource,
        query: SearchQuery,
        strategy: SearchStrategy
    ) -> List[Paper]:
        papers = await source.search(
            query=query.to_string(),
            max_results=strategy.max_per_source,
            date_from=strategy.analysis.date_range.get("from"),
            date_to=strategy.analysis.date_range.get("to")
        )

        # 메타데이터 보강
        for paper in papers:
            paper.source = source.name
            paper.search_query = query.to_string()

        return papers
```

### 3. Reader Agent

```python
class ReaderAgent:
    """
    논문 내용 추출 및 요약
    """
    async def read_paper(self, paper: Paper) -> PaperAnalysis:
        # PDF 다운로드 및 텍스트 추출
        if paper.pdf_url:
            full_text = await self.extract_text(paper.pdf_url)
        else:
            full_text = paper.abstract

        # 섹션 분리
        sections = self.parse_sections(full_text)

        # LLM으로 구조화된 분석
        analysis = await self.llm.analyze(
            title=paper.title,
            abstract=paper.abstract,
            sections=sections,
            prompt="""
            논문을 분석하고 다음을 추출하세요:

            1. 연구 목적 (1-2문장)
            2. 방법론 요약
            3. 주요 기여/발견
            4. 실험 결과 (수치 포함)
            5. 한계점
            6. 향후 연구 방향
            7. 핵심 인용문 (중요한 주장)

            기술적으로 정확하되 간결하게 작성하세요.
            """
        )

        # 핵심 도표/수식 추출
        figures = await self.extract_figures(paper.pdf_url)
        equations = self.extract_equations(full_text)

        return PaperAnalysis(
            paper=paper,
            purpose=analysis.purpose,
            methodology=analysis.methodology,
            contributions=analysis.contributions,
            results=analysis.results,
            limitations=analysis.limitations,
            future_work=analysis.future_work,
            key_quotes=analysis.key_quotes,
            figures=figures,
            equations=equations,
            reading_time=self.estimate_reading_time(full_text)
        )
```

### 4. Synthesis Agent

```python
class SynthesisAgent:
    """
    여러 논문의 내용을 종합 분석
    """
    async def synthesize(
        self,
        papers: List[PaperAnalysis],
        research_question: str
    ) -> Synthesis:
        # 주제별 그룹핑
        topic_clusters = await self.cluster_by_topic(papers)

        # 방법론 비교
        methodology_comparison = await self.compare_methodologies(papers)

        # 결과 종합
        findings_synthesis = await self.synthesize_findings(papers)

        # 연구 갭 식별
        research_gaps = await self.identify_gaps(
            papers, research_question
        )

        # LLM 종합 분석
        narrative = await self.llm.generate(
            research_question=research_question,
            topic_clusters=topic_clusters,
            methodology_comparison=methodology_comparison,
            findings=findings_synthesis,
            gaps=research_gaps,
            prompt="""
            문헌 조사 결과를 종합하여 분석하세요:

            1. 연구 질문에 대한 현재 지식 상태
            2. 주요 연구 흐름 및 트렌드
            3. 방법론적 접근의 진화
            4. 주요 발견사항들의 일치/불일치
            5. 연구 갭과 향후 연구 기회
            6. 실무적 시사점

            학술적 글쓰기 스타일로 작성하세요.
            """
        )

        return Synthesis(
            research_question=research_question,
            papers_analyzed=len(papers),
            topic_clusters=topic_clusters,
            methodology_comparison=methodology_comparison,
            findings=findings_synthesis,
            gaps=research_gaps,
            narrative=narrative
        )

    async def identify_gaps(
        self,
        papers: List[PaperAnalysis],
        research_question: str
    ) -> List[ResearchGap]:
        # 각 논문의 한계점 및 향후 연구 수집
        limitations = [p.limitations for p in papers]
        future_works = [p.future_work for p in papers]

        # LLM으로 갭 분석
        gaps = await self.llm.analyze(
            research_question=research_question,
            limitations=limitations,
            future_works=future_works,
            prompt="""
            기존 연구들의 한계점과 향후 연구 제안을 분석하여
            연구 갭을 식별하세요:

            각 갭에 대해:
            - 설명
            - 중요성 (high/medium/low)
            - 해결 가능성
            - 관련 논문 (근거)
            """
        )

        return gaps
```

### 5. Citation Agent

```python
class CitationAgent:
    """
    인용 관계 분석 및 핵심 논문 식별
    """
    async def analyze_citations(
        self,
        papers: List[Paper]
    ) -> CitationAnalysis:
        # 인용 그래프 구축
        citation_graph = await self.build_citation_graph(papers)

        # 핵심 논문 식별 (PageRank 등)
        influential_papers = self.find_influential_papers(citation_graph)

        # 인용 클러스터 분석
        clusters = self.cluster_citations(citation_graph)

        # 시간에 따른 인용 트렌드
        trends = await self.analyze_citation_trends(papers)

        # 인용 맥락 분석
        citation_contexts = await self.analyze_citation_contexts(papers)

        return CitationAnalysis(
            graph=citation_graph,
            influential_papers=influential_papers,
            clusters=clusters,
            trends=trends,
            contexts=citation_contexts
        )

    async def build_citation_graph(
        self,
        papers: List[Paper]
    ) -> nx.DiGraph:
        graph = nx.DiGraph()

        for paper in papers:
            graph.add_node(paper.id, **paper.metadata)

            # 인용 논문 조회
            citations = await self.semantic_scholar.get_citations(paper.id)
            for cited_paper in citations:
                graph.add_edge(paper.id, cited_paper.id)

            # 피인용 논문 조회
            references = await self.semantic_scholar.get_references(paper.id)
            for ref_paper in references:
                graph.add_edge(ref_paper.id, paper.id)

        return graph

    def find_influential_papers(
        self,
        graph: nx.DiGraph
    ) -> List[InfluentialPaper]:
        # PageRank 계산
        pagerank = nx.pagerank(graph)

        # 중심성 지표
        betweenness = nx.betweenness_centrality(graph)
        eigenvector = nx.eigenvector_centrality(graph, max_iter=1000)

        # 종합 점수
        papers = []
        for node_id in graph.nodes():
            score = (
                pagerank.get(node_id, 0) * 0.4 +
                betweenness.get(node_id, 0) * 0.3 +
                eigenvector.get(node_id, 0) * 0.3
            )
            papers.append(InfluentialPaper(
                id=node_id,
                metadata=graph.nodes[node_id],
                influence_score=score,
                citation_count=graph.in_degree(node_id),
                reference_count=graph.out_degree(node_id)
            ))

        return sorted(papers, key=lambda x: x.influence_score, reverse=True)
```

## 기술 구현

### Three.js 지식 그래프 시각화

```typescript
// KnowledgeGraph3D.vue
<template>
  <div ref="container" class="knowledge-graph">
    <!-- 검색/필터 패널 -->
    <div class="control-panel">
      <q-input v-model="searchTerm" placeholder="논문 검색..." />
      <q-select v-model="clusterFilter" :options="clusters" label="클러스터" />
      <q-slider v-model="yearRange" :min="2010" :max="2025" range />
    </div>

    <!-- 3D 그래프 -->
    <div ref="graphContainer" class="graph-container" />

    <!-- 논문 상세 패널 -->
    <transition name="slide">
      <paper-detail-panel
        v-if="selectedPaper"
        :paper="selectedPaper"
        @close="selectedPaper = null"
      />
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import ForceGraph3D from '3d-force-graph'
import * as THREE from 'three'
import SpriteText from 'three-spritetext'

const container = ref<HTMLDivElement>()
const graphContainer = ref<HTMLDivElement>()
const selectedPaper = ref<Paper | null>(null)
const searchTerm = ref('')
const yearRange = ref([2020, 2025])

let graph: ForceGraph3D

onMounted(async () => {
  const data = await fetchGraphData()
  initGraph(data)
})

function initGraph(data: GraphData) {
  graph = ForceGraph3D()(graphContainer.value!)
    .graphData(data)
    .nodeThreeObject(node => createNodeObject(node))
    .linkThreeObject(link => createLinkObject(link))
    .linkPositionUpdate((sprite, { start, end }) => {
      const middlePos = {
        x: start.x + (end.x - start.x) / 2,
        y: start.y + (end.y - start.y) / 2,
        z: start.z + (end.z - start.z) / 2
      }
      Object.assign(sprite.position, middlePos)
    })
    .onNodeClick(handleNodeClick)
    .onNodeHover(handleNodeHover)
    .d3Force('charge', d3.forceManyBody().strength(-50))
    .d3Force('link', d3.forceLink().distance(link => {
      // 인용 관계에 따른 거리
      return 50 + (link.citations || 0) * 2
    }))
    .warmupTicks(100)
    .cooldownTicks(0)

  // 카메라 초기 위치
  graph.cameraPosition({ x: 200, y: 200, z: 200 })
}

function createNodeObject(node: GraphNode): THREE.Object3D {
  const group = new THREE.Group()

  // 노드 크기: 인용 수에 비례
  const size = Math.max(3, Math.log(node.citationCount + 1) * 2)

  // 색상: 클러스터에 따라
  const color = clusterColors[node.cluster] || 0x666666

  // 메인 구체
  const geometry = new THREE.SphereGeometry(size, 16, 16)
  const material = new THREE.MeshPhongMaterial({
    color,
    transparent: true,
    opacity: 0.8
  })
  const sphere = new THREE.Mesh(geometry, material)
  group.add(sphere)

  // 영향력 있는 논문은 글로우 효과
  if (node.influenceScore > 0.8) {
    const glowGeometry = new THREE.SphereGeometry(size * 1.5, 16, 16)
    const glowMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.2
    })
    const glow = new THREE.Mesh(glowGeometry, glowMaterial)
    group.add(glow)
  }

  // 라벨 (호버 시 표시)
  const label = new SpriteText(node.shortTitle)
  label.color = '#ffffff'
  label.textHeight = 2
  label.position.y = size + 2
  label.visible = false
  group.add(label)

  group.userData = { node, label }

  return group
}

function createLinkObject(link: GraphLink): THREE.Object3D {
  // 인용 방향 표시
  const material = new THREE.LineBasicMaterial({
    color: getCitationColor(link.citationType),
    transparent: true,
    opacity: 0.4
  })

  const geometry = new THREE.BufferGeometry()
  const line = new THREE.Line(geometry, material)

  return line
}

function handleNodeClick(node: GraphNode) {
  selectedPaper.value = node.paper

  // 관련 논문 하이라이트
  highlightRelatedPapers(node)

  // 카메라 이동
  const distance = 100
  const distRatio = 1 + distance / Math.hypot(node.x, node.y, node.z)
  graph.cameraPosition(
    { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio },
    node,
    3000
  )
}

function handleNodeHover(node: GraphNode | null) {
  // 호버된 노드의 라벨 표시
  graph.graphData().nodes.forEach((n: any) => {
    const obj = graph.getGraphObj(n)
    if (obj?.userData?.label) {
      obj.userData.label.visible = (n === node)
    }
  })
}

function highlightRelatedPapers(node: GraphNode) {
  const relatedIds = new Set([
    node.id,
    ...node.citations,
    ...node.references
  ])

  graph.graphData().nodes.forEach((n: any) => {
    const obj = graph.getGraphObj(n) as THREE.Group
    const mesh = obj.children[0] as THREE.Mesh
    const material = mesh.material as THREE.MeshPhongMaterial

    if (relatedIds.has(n.id)) {
      material.opacity = 1
      material.emissive.setHex(0x333333)
    } else {
      material.opacity = 0.2
      material.emissive.setHex(0x000000)
    }
  })
}

// 검색 필터
watch(searchTerm, (term) => {
  if (!term) {
    resetHighlight()
    return
  }

  const matchingNodes = graph.graphData().nodes.filter((n: GraphNode) =>
    n.title.toLowerCase().includes(term.toLowerCase()) ||
    n.authors.some(a => a.toLowerCase().includes(term.toLowerCase()))
  )

  highlightNodes(matchingNodes.map(n => n.id))
})
</script>

<style scoped>
.knowledge-graph {
  position: relative;
  width: 100%;
  height: 100vh;
}

.control-panel {
  position: absolute;
  top: 20px;
  left: 20px;
  z-index: 100;
  background: rgba(0, 0, 0, 0.7);
  padding: 16px;
  border-radius: 8px;
}

.graph-container {
  width: 100%;
  height: 100%;
}
</style>
```

## 모니터링

### 연구 지원 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("research_assistant")

# 검색 효율성
search_recall = meter.create_gauge(
    "research.search.recall",
    description="검색 재현율"
)

# 요약 품질 (사용자 피드백 기반)
summary_quality = meter.create_gauge(
    "research.summary.quality",
    description="요약 품질 점수"
)

# 처리된 논문 수
papers_processed = meter.create_counter(
    "research.papers.processed",
    description="처리된 논문 수"
)
```

## 확장 포인트

1. **실시간 논문 추적**: 새 논문 발행 시 자동 알림
2. **협업 주석**: 팀 단위 논문 주석 및 토론
3. **자동 실험 재현**: 논문 코드 자동 실행 및 검증
4. **특허 분석**: 특허 데이터베이스 통합 분석
