---
sidebar_position: 2
---

# 자동화된 테스트 에이전트

## 개요

코드 변경 사항을 분석하여 테스트 케이스를 자동 생성하고, 테스트 실행 및 결과 분석을 수행하는 멀티 에이전트 테스팅 시스템입니다.

## 사용자 스토리

### 시나리오: 새 기능에 대한 테스트 자동 생성

> **개발자 김현우**가 결제 모듈에 새로운 할인 로직을 추가했습니다.

1. 코드 변경 감지 시 **Analyzer Agent**가 변경된 함수/클래스 식별
2. **Spec Agent**가 기존 테스트와 문서를 분석하여 테스트 요구사항 도출
3. **Generator Agent**가 단위 테스트, 통합 테스트, E2E 테스트 생성
4. **Mutation Agent**가 뮤테이션 테스팅으로 테스트 품질 검증
5. **Runner Agent**가 테스트 실행 및 병렬 처리
6. **Reporter Agent**가 커버리지 및 결과 보고서 생성
7. 테스트 실패 시 **Debugger Agent**가 원인 분석 및 수정 제안

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                     CI/CD Pipeline Trigger                           │
│            (GitHub Actions / GitLab CI / Jenkins)                   │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    FastAPI Testing Service
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                     LangGraph Test Orchestrator                      │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Analyzer │   │  Spec   │   │Generator│   │Mutation │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                 │                 │
         ┌────▼────┐       ┌───▼───┐       ┌─────▼─────┐
         │ Runner  │       │Debugger│       │ Reporter  │
         │  Agent  │       │ Agent  │       │   Agent   │
         └─────────┘       └────────┘       └───────────┘
              │
    ┌─────────┼─────────┐
    │         │         │
┌───▼───┐ ┌──▼──┐ ┌────▼────┐
│pytest │ │Jest │ │Playwright│
│       │ │     │ │  (E2E)   │
└───────┘ └─────┘ └─────────┘
```

## 에이전트 정의

### 1. Analyzer Agent

```python
class AnalyzerAgent:
    """
    코드 변경 사항을 분석하여 테스트가 필요한 영역 식별
    """
    async def analyze(
        self,
        diff: GitDiff,
        codebase: CodebaseContext
    ) -> TestAnalysis:
        changed_functions = []
        changed_classes = []

        for file in diff.files:
            if file.is_test_file():
                continue

            # AST 파싱으로 변경된 함수/클래스 식별
            old_ast = self.parse_ast(file.old_content)
            new_ast = self.parse_ast(file.new_content)

            changes = self.diff_ast(old_ast, new_ast)

            for change in changes:
                if change.type == "function":
                    changed_functions.append(FunctionInfo(
                        name=change.name,
                        file=file.path,
                        signature=change.signature,
                        dependencies=self.extract_dependencies(change),
                        complexity=self.calculate_complexity(change)
                    ))
                elif change.type == "class":
                    changed_classes.append(ClassInfo(
                        name=change.name,
                        file=file.path,
                        methods=change.methods,
                        properties=change.properties
                    ))

        # 영향 분석
        impact = await self.analyze_impact(
            changed_functions,
            changed_classes,
            codebase
        )

        return TestAnalysis(
            functions=changed_functions,
            classes=changed_classes,
            impact_scope=impact,
            existing_tests=await self.find_existing_tests(
                changed_functions + changed_classes
            ),
            priority_order=self.prioritize(impact)
        )
```

### 2. Spec Agent

```python
class SpecAgent:
    """
    테스트 요구사항 및 시나리오 도출
    """
    async def generate_specs(
        self,
        analysis: TestAnalysis,
        codebase: CodebaseContext
    ) -> List[TestSpec]:
        specs = []

        for func in analysis.functions:
            # 함수 시그니처 분석
            params = self.parse_parameters(func.signature)

            # LLM을 활용한 테스트 시나리오 도출
            scenarios = await self.llm.generate(
                function=func,
                params=params,
                dependencies=func.dependencies,
                prompt="""
                이 함수에 대한 테스트 시나리오를 생성하세요:

                1. 정상 케이스 (Happy Path)
                2. 경계값 테스트 (Boundary)
                3. 예외 케이스 (Edge Cases)
                4. 에러 처리 (Error Handling)

                각 시나리오에 대해:
                - 테스트 이름
                - 입력값
                - 예상 출력
                - 검증 조건
                """
            )

            # 기존 테스트와 중복 체크
            unique_scenarios = self.filter_duplicates(
                scenarios,
                analysis.existing_tests
            )

            specs.append(TestSpec(
                target=func,
                scenarios=unique_scenarios,
                coverage_goals=self.calculate_coverage_goals(func)
            ))

        return specs
```

### 3. Generator Agent

```python
class GeneratorAgent:
    """
    테스트 코드 자동 생성
    """
    templates = {
        "python": {
            "unit": "pytest",
            "integration": "pytest-asyncio",
            "e2e": "playwright"
        },
        "typescript": {
            "unit": "jest",
            "integration": "jest",
            "e2e": "playwright"
        }
    }

    async def generate(
        self,
        spec: TestSpec,
        language: str
    ) -> GeneratedTests:
        framework = self.templates[language]
        tests = []

        for scenario in spec.scenarios:
            # LLM으로 테스트 코드 생성
            test_code = await self.llm.generate(
                spec=spec,
                scenario=scenario,
                framework=framework[scenario.type],
                prompt=f"""
                다음 시나리오에 대한 {framework[scenario.type]} 테스트를 생성하세요:

                대상 함수: {spec.target.name}
                시나리오: {scenario.name}
                입력: {scenario.inputs}
                예상 출력: {scenario.expected_output}

                요구사항:
                - 명확한 테스트 이름 (Given-When-Then 형식)
                - 적절한 assertion 사용
                - 필요시 mock/fixture 사용
                - 에러 케이스는 예외 검증 포함
                """
            )

            # 코드 검증
            validated = await self.validate_syntax(test_code, language)

            if validated.is_valid:
                tests.append(GeneratedTest(
                    scenario=scenario,
                    code=test_code,
                    type=scenario.type,
                    file_path=self.determine_test_path(spec.target)
                ))
            else:
                # 재생성 시도
                test_code = await self.regenerate_with_feedback(
                    spec, scenario, validated.errors
                )
                tests.append(GeneratedTest(
                    scenario=scenario,
                    code=test_code,
                    type=scenario.type,
                    file_path=self.determine_test_path(spec.target)
                ))

        return GeneratedTests(
            target=spec.target,
            tests=tests,
            total_count=len(tests)
        )

# 생성된 테스트 예시
"""
# test_discount_calculator.py

import pytest
from decimal import Decimal
from src.payment.discount import DiscountCalculator

class TestDiscountCalculator:
    @pytest.fixture
    def calculator(self):
        return DiscountCalculator()

    # Given-When-Then 형식의 테스트명
    def test_given_percentage_discount_when_applied_then_returns_discounted_price(
        self,
        calculator
    ):
        # Given
        original_price = Decimal("100.00")
        discount_rate = Decimal("0.10")  # 10%

        # When
        result = calculator.apply_percentage(original_price, discount_rate)

        # Then
        assert result == Decimal("90.00")

    def test_given_zero_price_when_discount_applied_then_returns_zero(
        self,
        calculator
    ):
        # Given
        original_price = Decimal("0")
        discount_rate = Decimal("0.10")

        # When
        result = calculator.apply_percentage(original_price, discount_rate)

        # Then
        assert result == Decimal("0")

    def test_given_negative_discount_rate_when_applied_then_raises_value_error(
        self,
        calculator
    ):
        # Given
        original_price = Decimal("100.00")
        discount_rate = Decimal("-0.10")

        # When & Then
        with pytest.raises(ValueError, match="할인율은 0 이상이어야 합니다"):
            calculator.apply_percentage(original_price, discount_rate)
"""
```

### 4. Mutation Agent

```python
class MutationAgent:
    """
    뮤테이션 테스팅으로 테스트 품질 검증
    """
    mutation_operators = [
        "arithmetic",      # + -> -, * -> /
        "relational",      # < -> <=, == -> !=
        "logical",         # and -> or
        "constant",        # 값 변경
        "return",          # 반환값 변경
        "conditional",     # if 조건 반전
    ]

    async def test_quality(
        self,
        target: FunctionInfo,
        tests: List[GeneratedTest]
    ) -> MutationResult:
        mutants = []

        # 뮤턴트 생성
        for operator in self.mutation_operators:
            mutant_code = self.apply_mutation(
                target.source_code,
                operator
            )
            mutants.append(Mutant(
                operator=operator,
                code=mutant_code,
                location=self.get_mutation_location()
            ))

        # 뮤턴트에 대해 테스트 실행
        killed = 0
        survived = []

        for mutant in mutants:
            # 뮤턴트 코드로 대체
            with self.patch_code(target.file, mutant.code):
                result = await self.run_tests(tests)

                if result.has_failures:
                    killed += 1
                else:
                    survived.append(mutant)

        mutation_score = killed / len(mutants) if mutants else 1.0

        # 생존한 뮤턴트에 대한 추가 테스트 제안
        suggestions = []
        if survived:
            suggestions = await self.llm.suggest(
                survived_mutants=survived,
                existing_tests=tests,
                prompt="""
                다음 뮤턴트들이 기존 테스트에서 검출되지 않았습니다.
                이를 잡을 수 있는 추가 테스트 케이스를 제안하세요.
                """
            )

        return MutationResult(
            total_mutants=len(mutants),
            killed=killed,
            survived=len(survived),
            mutation_score=mutation_score,
            improvement_suggestions=suggestions
        )
```

### 5. Runner Agent

```python
class RunnerAgent:
    """
    테스트 실행 및 병렬 처리
    """
    async def run(
        self,
        tests: List[GeneratedTest],
        config: RunConfig
    ) -> TestRunResult:
        # 테스트 유형별 분류
        unit_tests = [t for t in tests if t.type == "unit"]
        integration_tests = [t for t in tests if t.type == "integration"]
        e2e_tests = [t for t in tests if t.type == "e2e"]

        results = []

        # 단위 테스트: 최대 병렬 실행
        if unit_tests:
            unit_result = await self.run_parallel(
                unit_tests,
                workers=config.max_workers
            )
            results.append(unit_result)

        # 통합 테스트: 제한된 병렬 실행
        if integration_tests:
            # 테스트 환경 설정
            async with self.setup_test_environment(config.integration_env):
                integration_result = await self.run_parallel(
                    integration_tests,
                    workers=min(config.max_workers, 4)
                )
                results.append(integration_result)

        # E2E 테스트: 순차 또는 제한된 병렬
        if e2e_tests:
            async with self.setup_browser_context(config.browser_config):
                e2e_result = await self.run_sequential(e2e_tests)
                results.append(e2e_result)

        return TestRunResult(
            results=results,
            total_passed=sum(r.passed for r in results),
            total_failed=sum(r.failed for r in results),
            total_skipped=sum(r.skipped for r in results),
            duration=sum(r.duration for r in results)
        )

    async def run_parallel(
        self,
        tests: List[GeneratedTest],
        workers: int
    ) -> RunResult:
        semaphore = asyncio.Semaphore(workers)

        async def run_with_semaphore(test):
            async with semaphore:
                return await self.execute_test(test)

        results = await asyncio.gather(*[
            run_with_semaphore(test) for test in tests
        ])

        return RunResult(
            tests=tests,
            outcomes=results,
            passed=sum(1 for r in results if r.status == "passed"),
            failed=sum(1 for r in results if r.status == "failed"),
            skipped=sum(1 for r in results if r.status == "skipped"),
            duration=sum(r.duration for r in results)
        )
```

### 6. Debugger Agent

```python
class DebuggerAgent:
    """
    테스트 실패 원인 분석 및 수정 제안
    """
    async def analyze_failure(
        self,
        test: GeneratedTest,
        failure: TestFailure
    ) -> DebugAnalysis:
        # 에러 메시지 파싱
        error_info = self.parse_error(failure.error_message)

        # 스택 트레이스 분석
        stack_analysis = self.analyze_stack_trace(failure.stack_trace)

        # 관련 코드 컨텍스트 수집
        context = await self.gather_context(
            test.target,
            stack_analysis.relevant_files
        )

        # LLM으로 원인 분석
        analysis = await self.llm.analyze(
            test_code=test.code,
            target_code=context.target_source,
            error=error_info,
            stack_trace=failure.stack_trace,
            prompt="""
            테스트 실패를 분석하고 다음을 제공하세요:

            1. 실패 원인 (root cause)
            2. 문제가 테스트 코드에 있는지, 대상 코드에 있는지
            3. 구체적인 수정 방법
            4. 수정된 코드 (있다면)

            가능한 원인:
            - 테스트 로직 오류
            - 대상 코드의 버그
            - Mock/Fixture 설정 문제
            - 비동기 처리 문제
            - 환경 의존성 문제
            """
        )

        return DebugAnalysis(
            test=test,
            failure=failure,
            root_cause=analysis.root_cause,
            is_test_bug=analysis.is_test_bug,
            suggested_fix=analysis.suggested_fix,
            fixed_code=analysis.fixed_code,
            confidence=analysis.confidence
        )
```

## 워크플로우

### Temporal 기반 테스트 파이프라인

```python
@workflow.defn
class TestGenerationWorkflow:
    @workflow.run
    async def run(self, trigger: TestTrigger) -> TestPipelineResult:
        # 1. 코드 변경 분석
        analysis = await workflow.execute_activity(
            analyze_changes,
            trigger.commit_hash,
            start_to_close_timeout=timedelta(minutes=2)
        )

        if not analysis.functions and not analysis.classes:
            return TestPipelineResult(status="no_changes")

        # 2. 테스트 스펙 생성
        specs = await workflow.execute_activity(
            generate_specs,
            analysis,
            start_to_close_timeout=timedelta(minutes=5)
        )

        # 3. 테스트 코드 생성 (병렬)
        generated_tests = await asyncio.gather(*[
            workflow.execute_activity(
                generate_tests,
                spec,
                start_to_close_timeout=timedelta(minutes=3)
            )
            for spec in specs
        ])

        all_tests = [t for gen in generated_tests for t in gen.tests]

        # 4. 테스트 실행
        run_result = await workflow.execute_activity(
            run_tests,
            all_tests,
            start_to_close_timeout=timedelta(minutes=30)
        )

        # 5. 실패 분석
        if run_result.total_failed > 0:
            debug_results = await asyncio.gather(*[
                workflow.execute_activity(
                    debug_failure,
                    failure,
                    start_to_close_timeout=timedelta(minutes=5)
                )
                for failure in run_result.failures
            ])
        else:
            debug_results = []

        # 6. 뮤테이션 테스팅 (선택적)
        if trigger.enable_mutation_testing:
            mutation_result = await workflow.execute_activity(
                run_mutation_testing,
                analysis.functions,
                all_tests,
                start_to_close_timeout=timedelta(minutes=20)
            )
        else:
            mutation_result = None

        # 7. 보고서 생성
        report = await workflow.execute_activity(
            generate_report,
            run_result,
            debug_results,
            mutation_result,
            start_to_close_timeout=timedelta(minutes=2)
        )

        return TestPipelineResult(
            status="completed",
            tests_generated=len(all_tests),
            tests_passed=run_result.total_passed,
            tests_failed=run_result.total_failed,
            mutation_score=mutation_result.mutation_score if mutation_result else None,
            report_url=report.url
        )
```

## 모니터링

### 테스트 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("test_automation")

# 테스트 생성 지표
tests_generated = meter.create_counter(
    "test.generated",
    description="생성된 테스트 수"
)

# 테스트 실행 시간
test_duration = meter.create_histogram(
    "test.duration",
    description="테스트 실행 시간",
    unit="seconds"
)

# 뮤테이션 스코어
mutation_score = meter.create_gauge(
    "test.mutation_score",
    description="뮤테이션 테스트 점수"
)

# 테스트 커버리지
test_coverage = meter.create_gauge(
    "test.coverage",
    description="코드 커버리지 (%)"
)
```

## 확장 포인트

1. **Property-based Testing**: Hypothesis 등을 활용한 속성 기반 테스트 생성
2. **Visual Regression**: 스크린샷 기반 UI 변경 감지
3. **성능 테스트 생성**: 로드 테스트, 벤치마크 자동 생성
4. **Flaky Test 감지**: 불안정한 테스트 자동 식별 및 수정
