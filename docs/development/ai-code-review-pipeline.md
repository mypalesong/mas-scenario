---
sidebar_position: 1
---

# AI 코드 리뷰 파이프라인

## 개요

Pull Request가 생성되면 자동으로 코드 품질, 보안 취약점, 아키텍처 준수 여부를 검토하는 멀티 에이전트 코드 리뷰 시스템입니다.

## 사용자 스토리

### 시나리오: PR 자동 리뷰

> **개발자 최민지**가 새로운 기능을 구현하고 PR을 생성합니다.

1. GitHub webhook이 PR 생성 이벤트를 감지
2. **Diff Analyzer Agent**가 변경 사항을 파싱하고 영향 범위 분석
3. **Code Quality Agent**가 코딩 스타일, 복잡도, 중복 코드 검사
4. **Security Agent**가 보안 취약점 스캐닝 (OWASP Top 10, 인젝션 등)
5. **Architecture Agent**가 아키텍처 원칙 준수 여부 확인
6. **Test Coverage Agent**가 테스트 커버리지 분석
7. **Documentation Agent**가 문서화 상태 점검
8. **Synthesizer Agent**가 모든 리뷰 결과를 종합하여 PR 코멘트 작성
9. 심각한 이슈 발견 시 자동으로 "Changes Requested" 상태로 변경

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                       GitHub / GitLab                                │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────────────┐ │
│  │   Repository   │  │  Pull Request  │  │     Webhook Events     │ │
│  └────────────────┘  └────────────────┘  └────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                          Webhook Handler
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                      FastAPI Code Review Service                     │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │                   Review Queue (Redis)                         │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                │
                     LangGraph Review Orchestrator
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │           │               │               │           │
┌───▼───┐ ┌────▼────┐ ┌────────▼────────┐ ┌────▼────┐ ┌────▼────┐
│  Diff │ │  Code   │ │    Security     │ │  Arch   │ │  Test   │
│Analyzer│ │ Quality │ │     Agent       │ │  Agent  │ │Coverage │
└───────┘ └─────────┘ └─────────────────┘ └─────────┘ └─────────┘
                                │
                     ┌──────────▼──────────┐
                     │   Synthesizer       │
                     │      Agent          │
                     └─────────────────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
         ┌────▼────┐       ┌───▼───┐       ┌─────▼─────┐
         │  GitHub │       │ Slack │       │   JIRA    │
         │   API   │       │ Alert │       │   Issue   │
         └─────────┘       └───────┘       └───────────┘
```

## 에이전트 정의

### 1. Diff Analyzer Agent

```python
class DiffAnalyzerAgent:
    """
    PR의 변경 사항을 분석하고 리뷰 전략 수립
    """
    async def analyze(self, pr: PullRequest) -> DiffAnalysis:
        # Git diff 파싱
        diff = await self.github_client.get_diff(pr)

        files_changed = []
        for file in diff.files:
            analysis = await self.analyze_file(file)
            files_changed.append(FileChange(
                path=file.path,
                change_type=file.status,  # added, modified, deleted
                lines_added=file.additions,
                lines_removed=file.deletions,
                complexity_delta=analysis.complexity_delta,
                risk_level=self.assess_risk(file)
            ))

        # 변경 영향도 분석
        impact = await self.llm.analyze(
            diff=diff,
            prompt="""
            이 변경사항의 영향 범위를 분석하세요:
            1. 영향받는 모듈/컴포넌트
            2. 잠재적 사이드 이펙트
            3. 리뷰 우선순위
            """
        )

        return DiffAnalysis(
            files=files_changed,
            total_additions=sum(f.lines_added for f in files_changed),
            total_deletions=sum(f.lines_removed for f in files_changed),
            impact_analysis=impact,
            suggested_reviewers=await self.suggest_reviewers(files_changed)
        )
```

### 2. Code Quality Agent

```python
class CodeQualityAgent:
    """
    코드 품질 메트릭 분석 및 개선 제안
    """
    checks = [
        "cyclomatic_complexity",
        "cognitive_complexity",
        "code_duplication",
        "naming_conventions",
        "function_length",
        "dependency_cycles"
    ]

    async def review(
        self,
        file: FileChange,
        content: str
    ) -> QualityReport:
        issues = []

        # 정적 분석 도구 실행
        static_analysis = await self.run_linters(file.path, content)
        issues.extend(static_analysis.issues)

        # 복잡도 분석
        complexity = self.calculate_complexity(content)
        if complexity.cyclomatic > 10:
            issues.append(Issue(
                type="complexity",
                severity="warning",
                message=f"함수 복잡도가 {complexity.cyclomatic}로 높습니다",
                suggestion="함수를 더 작은 단위로 분리하세요"
            ))

        # LLM 기반 코드 리뷰
        llm_review = await self.llm.review(
            code=content,
            language=file.language,
            prompt="""
            코드 품질 관점에서 다음을 검토하세요:
            1. 가독성 개선점
            2. 성능 최적화 가능 부분
            3. 에러 처리 미흡 부분
            4. 리팩토링 제안
            개선이 필요한 부분만 구체적으로 언급하세요.
            """
        )

        issues.extend(llm_review.issues)

        return QualityReport(
            file=file.path,
            issues=issues,
            complexity_score=complexity,
            maintainability_index=self.calculate_maintainability(content)
        )
```

### 3. Security Agent

```python
class SecurityAgent:
    """
    보안 취약점 스캐닝 및 수정 제안
    """
    vulnerability_patterns = {
        "sql_injection": r"execute\s*\(\s*[\"'].*\+.*[\"']\s*\)",
        "xss": r"innerHTML\s*=.*\+",
        "path_traversal": r"\.\./",
        "hardcoded_secret": r"(api_key|password|secret)\s*=\s*[\"'][^\"']+[\"']"
    }

    async def scan(
        self,
        file: FileChange,
        content: str
    ) -> SecurityReport:
        vulnerabilities = []

        # 패턴 기반 스캔
        for vuln_type, pattern in self.vulnerability_patterns.items():
            matches = re.finditer(pattern, content, re.IGNORECASE)
            for match in matches:
                line_num = content[:match.start()].count('\n') + 1
                vulnerabilities.append(Vulnerability(
                    type=vuln_type,
                    severity=self.get_severity(vuln_type),
                    line=line_num,
                    code_snippet=match.group(),
                    cwe_id=self.get_cwe_id(vuln_type)
                ))

        # SAST 도구 실행
        sast_results = await self.run_sast(file.path, content)
        vulnerabilities.extend(sast_results)

        # LLM 기반 심층 분석
        llm_analysis = await self.llm.analyze(
            code=content,
            file_type=file.language,
            prompt="""
            보안 관점에서 코드를 분석하세요:
            1. OWASP Top 10 취약점 존재 여부
            2. 인증/인가 로직 취약점
            3. 민감 데이터 노출 위험
            4. 암호화 관련 문제
            발견된 취약점에 대해 구체적인 수정 방법을 제시하세요.
            """
        )

        vulnerabilities.extend(llm_analysis.vulnerabilities)

        return SecurityReport(
            file=file.path,
            vulnerabilities=vulnerabilities,
            risk_score=self.calculate_risk_score(vulnerabilities),
            requires_security_review=any(
                v.severity == "critical" for v in vulnerabilities
            )
        )
```

### 4. Architecture Agent

```python
class ArchitectureAgent:
    """
    아키텍처 원칙 준수 및 설계 패턴 검토
    """
    def __init__(self, project_config: ProjectConfig):
        self.rules = project_config.architecture_rules
        self.allowed_dependencies = project_config.dependency_rules

    async def review(
        self,
        files: List[FileChange],
        project_structure: ProjectStructure
    ) -> ArchitectureReport:
        violations = []

        # 레이어 의존성 검증
        for file in files:
            layer = self.identify_layer(file.path)
            imports = self.extract_imports(file.content)

            for imp in imports:
                target_layer = self.identify_layer(imp)
                if not self.is_allowed_dependency(layer, target_layer):
                    violations.append(ArchitectureViolation(
                        type="layer_violation",
                        file=file.path,
                        message=f"{layer}에서 {target_layer}로의 의존은 허용되지 않습니다",
                        rule=self.get_rule_reference(layer, target_layer)
                    ))

        # 설계 패턴 검토
        patterns = await self.detect_patterns(files)

        # LLM 기반 아키텍처 리뷰
        arch_review = await self.llm.review(
            files=[f.summary() for f in files],
            project_rules=self.rules,
            prompt="""
            아키텍처 관점에서 변경사항을 검토하세요:
            1. SOLID 원칙 준수 여부
            2. 결합도/응집도 평가
            3. 확장성 고려 여부
            4. 기존 패턴과의 일관성
            """
        )

        return ArchitectureReport(
            violations=violations,
            detected_patterns=patterns,
            recommendations=arch_review.recommendations,
            overall_score=self.calculate_arch_score(violations)
        )
```

### 5. Synthesizer Agent

```python
class SynthesizerAgent:
    """
    모든 리뷰 결과를 종합하여 최종 리뷰 코멘트 생성
    """
    async def synthesize(
        self,
        pr: PullRequest,
        reviews: Dict[str, Any]
    ) -> FinalReview:
        # 심각도별 이슈 분류
        critical_issues = []
        warnings = []
        suggestions = []

        for agent_name, report in reviews.items():
            for issue in report.get_issues():
                if issue.severity == "critical":
                    critical_issues.append((agent_name, issue))
                elif issue.severity == "warning":
                    warnings.append((agent_name, issue))
                else:
                    suggestions.append((agent_name, issue))

        # LLM으로 종합 리뷰 생성
        summary = await self.llm.generate(
            pr_title=pr.title,
            pr_description=pr.description,
            critical_issues=critical_issues,
            warnings=warnings,
            suggestions=suggestions,
            prompt="""
            Pull Request에 대한 종합 리뷰를 작성하세요:

            ## 형식
            1. 변경사항 요약 (1-2문장)
            2. 👍 잘한 점 (있다면)
            3. 🚨 반드시 수정 필요 (critical)
            4. ⚠️ 수정 권장 (warning)
            5. 💡 개선 제안 (suggestions)
            6. 최종 판정 (approve/request_changes)

            친절하지만 명확하게, 구체적인 코드 라인을 참조하여 작성하세요.
            """
        )

        # PR 상태 결정
        decision = "approve" if not critical_issues else "request_changes"

        return FinalReview(
            summary=summary,
            decision=decision,
            critical_count=len(critical_issues),
            warning_count=len(warnings),
            suggestion_count=len(suggestions),
            inline_comments=self.generate_inline_comments(reviews)
        )
```

## 워크플로우

### LangGraph 리뷰 파이프라인

```python
from langgraph.graph import StateGraph, END

class ReviewState(TypedDict):
    pr: PullRequest
    diff_analysis: Optional[DiffAnalysis]
    quality_reports: List[QualityReport]
    security_reports: List[SecurityReport]
    architecture_report: Optional[ArchitectureReport]
    test_coverage: Optional[TestCoverage]
    final_review: Optional[FinalReview]

def create_review_graph():
    workflow = StateGraph(ReviewState)

    # 노드 추가
    workflow.add_node("analyze_diff", analyze_diff_node)
    workflow.add_node("quality_review", quality_review_node)
    workflow.add_node("security_scan", security_scan_node)
    workflow.add_node("arch_review", arch_review_node)
    workflow.add_node("test_coverage", test_coverage_node)
    workflow.add_node("synthesize", synthesize_node)
    workflow.add_node("post_review", post_review_node)

    # 병렬 실행을 위한 분기
    workflow.add_edge("analyze_diff", "quality_review")
    workflow.add_edge("analyze_diff", "security_scan")
    workflow.add_edge("analyze_diff", "arch_review")
    workflow.add_edge("analyze_diff", "test_coverage")

    # 병렬 작업 후 합류
    workflow.add_edge("quality_review", "synthesize")
    workflow.add_edge("security_scan", "synthesize")
    workflow.add_edge("arch_review", "synthesize")
    workflow.add_edge("test_coverage", "synthesize")

    # 최종 처리
    workflow.add_edge("synthesize", "post_review")
    workflow.add_edge("post_review", END)

    workflow.set_entry_point("analyze_diff")

    return workflow.compile()

# 노드 구현 예시
async def quality_review_node(state: ReviewState) -> ReviewState:
    agent = CodeQualityAgent()
    reports = []

    for file in state["diff_analysis"].files:
        if file.change_type != "deleted":
            content = await get_file_content(state["pr"], file.path)
            report = await agent.review(file, content)
            reports.append(report)

    return {"quality_reports": reports}
```

## 기술 구현

### FastAPI Webhook Handler

```python
from fastapi import FastAPI, Request, HTTPException
from github import Github
import hmac
import hashlib

app = FastAPI()

@app.post("/webhook/github")
async def github_webhook(request: Request):
    # 서명 검증
    signature = request.headers.get("X-Hub-Signature-256")
    body = await request.body()

    if not verify_signature(body, signature):
        raise HTTPException(status_code=401, detail="Invalid signature")

    payload = await request.json()
    event_type = request.headers.get("X-GitHub-Event")

    if event_type == "pull_request":
        action = payload["action"]

        if action in ["opened", "synchronize", "reopened"]:
            # 리뷰 워크플로우 시작
            pr_data = PullRequest(
                repo=payload["repository"]["full_name"],
                number=payload["pull_request"]["number"],
                title=payload["pull_request"]["title"],
                description=payload["pull_request"]["body"],
                base=payload["pull_request"]["base"]["ref"],
                head=payload["pull_request"]["head"]["ref"]
            )

            # 비동기 처리
            await review_queue.enqueue(pr_data)

            return {"status": "review_queued"}

    return {"status": "ignored"}

async def post_review_to_github(pr: PullRequest, review: FinalReview):
    g = Github(settings.GITHUB_TOKEN)
    repo = g.get_repo(pr.repo)
    pull = repo.get_pull(pr.number)

    # 종합 리뷰 코멘트
    pull.create_review(
        body=review.summary,
        event="APPROVE" if review.decision == "approve" else "REQUEST_CHANGES",
        comments=[
            {
                "path": c.path,
                "line": c.line,
                "body": c.message
            }
            for c in review.inline_comments
        ]
    )
```

### Vue3 리뷰 대시보드

```vue
<template>
  <q-page class="review-dashboard">
    <!-- PR 목록 -->
    <q-table
      :rows="pullRequests"
      :columns="columns"
      row-key="number"
      @row-click="selectPR"
    >
      <template v-slot:body-cell-status="props">
        <q-td :props="props">
          <q-badge
            :color="getStatusColor(props.row.reviewStatus)"
            :label="props.row.reviewStatus"
          />
        </q-td>
      </template>

      <template v-slot:body-cell-issues="props">
        <q-td :props="props">
          <q-chip color="red" v-if="props.row.criticalCount">
            🚨 {{ props.row.criticalCount }}
          </q-chip>
          <q-chip color="orange" v-if="props.row.warningCount">
            ⚠️ {{ props.row.warningCount }}
          </q-chip>
        </q-td>
      </template>
    </q-table>

    <!-- 상세 리뷰 패널 -->
    <q-dialog v-model="showDetail" maximized>
      <q-card>
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">{{ selectedPR?.title }}</div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>

        <q-card-section>
          <q-tabs v-model="activeTab">
            <q-tab name="summary" label="요약" />
            <q-tab name="quality" label="코드 품질" />
            <q-tab name="security" label="보안" />
            <q-tab name="architecture" label="아키텍처" />
          </q-tabs>

          <q-tab-panels v-model="activeTab">
            <q-tab-panel name="summary">
              <review-summary :review="selectedReview" />
            </q-tab-panel>
            <q-tab-panel name="quality">
              <quality-report :reports="selectedReview?.qualityReports" />
            </q-tab-panel>
            <q-tab-panel name="security">
              <security-report :reports="selectedReview?.securityReports" />
            </q-tab-panel>
            <q-tab-panel name="architecture">
              <arch-report :report="selectedReview?.architectureReport" />
            </q-tab-panel>
          </q-tab-panels>
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-page>
</template>
```

## 모니터링

### 리뷰 성능 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("code_review")

# 리뷰 처리 시간
review_duration = meter.create_histogram(
    "code_review.duration",
    description="PR 리뷰 처리 시간",
    unit="seconds"
)

# 발견된 이슈 수
issues_found = meter.create_counter(
    "code_review.issues_found",
    description="발견된 이슈 수"
)

# 에이전트별 정확도 (human feedback 기반)
agent_accuracy = meter.create_gauge(
    "code_review.agent_accuracy",
    description="에이전트 리뷰 정확도"
)
```

## 확장 포인트

1. **자동 수정 제안**: AI가 직접 수정 코드를 제안
2. **학습 시스템**: 리뷰어 피드백으로 모델 개선
3. **팀별 커스터마이징**: 팀/프로젝트별 룰 설정
4. **IDE 통합**: 커밋 전 사전 검사
