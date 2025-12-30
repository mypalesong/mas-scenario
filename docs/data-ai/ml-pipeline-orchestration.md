---
sidebar_position: 2
---

# ML 파이프라인 오케스트레이션

## 개요

데이터 수집부터 모델 배포까지 전체 ML 라이프사이클을 자동화하고 관리하는 멀티 에이전트 MLOps 플랫폼입니다.

## 사용자 스토리

### 시나리오: 자동 모델 재학습 및 배포

> **ML 엔지니어 박현수**가 모델 성능 저하를 감지하면 자동으로 재학습하고 검증 후 배포하는 파이프라인이 필요합니다.

1. **Monitor Agent**가 프로덕션 모델의 성능 메트릭 모니터링
2. 성능 저하 감지 시 **Data Agent**가 최신 데이터 수집 및 전처리
3. **Feature Agent**가 피처 엔지니어링 및 피처 스토어 업데이트
4. **Training Agent**가 하이퍼파라미터 최적화 및 모델 재학습
5. **Validation Agent**가 모델 품질 검증 (A/B 테스트, 섀도우 모드)
6. **Registry Agent**가 모델 버전 관리 및 메타데이터 기록
7. **Deploy Agent**가 카나리 배포 실행
8. **Explain Agent**가 모델 해석 및 보고서 생성

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                       MLOps Dashboard                                │
│                    (Vue3 + Quasar + Three.js)                       │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌──────────────────┐  │
│  │  Pipeline  │ │ Experiment │ │   Model    │ │   Performance    │  │
│  │  Status    │ │  Tracker   │ │  Registry  │ │    Metrics       │  │
│  └────────────┘ └────────────┘ └────────────┘ └──────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                                │
                    FastAPI MLOps Control Plane
                                │
┌─────────────────────────────────────────────────────────────────────┐
│                    LangGraph ML Orchestrator                         │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │              Temporal Workflow Engine                          │ │
│  └────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │ Monitor │   │  Data   │   │ Feature │   │Training │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └─────────┘
         │              │              │              │
    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
    │Validation│   │Registry │   │ Deploy  │   │ Explain │
    │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │
    └─────────┘   └─────────┘   └─────────┘   └──────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
   ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
   │ Feature │            │  Model  │            │ Serving │
   │  Store  │            │ Registry│            │ Cluster │
   └──────────┘            └─────────┘            └─────────┘
```

## 에이전트 정의

### 1. Monitor Agent

```python
class ModelMonitorAgent:
    """
    프로덕션 모델 성능 모니터링 및 드리프트 감지
    """
    def __init__(self):
        self.metrics_store = MetricsStore()
        self.drift_detector = DriftDetector()

    async def monitor(
        self,
        model_id: str
    ) -> AsyncGenerator[MonitoringAlert, None]:
        while True:
            # 성능 메트릭 수집
            metrics = await self.collect_metrics(model_id)

            # 데이터 드리프트 감지
            data_drift = await self.drift_detector.check_data_drift(
                model_id=model_id,
                window_hours=24
            )

            # 컨셉 드리프트 감지
            concept_drift = await self.drift_detector.check_concept_drift(
                model_id=model_id,
                ground_truth=await self.get_delayed_labels()
            )

            # 성능 저하 체크
            baseline = await self.get_baseline_metrics(model_id)
            degradation = self.check_degradation(metrics, baseline)

            if data_drift.detected or concept_drift.detected or degradation:
                yield MonitoringAlert(
                    model_id=model_id,
                    alert_type="performance_degradation",
                    metrics=metrics,
                    data_drift=data_drift,
                    concept_drift=concept_drift,
                    degradation=degradation,
                    recommendation=await self.generate_recommendation(
                        metrics, data_drift, concept_drift
                    )
                )

            await asyncio.sleep(300)  # 5분 간격

    async def collect_metrics(self, model_id: str) -> ModelMetrics:
        return ModelMetrics(
            accuracy=await self.get_accuracy(model_id),
            precision=await self.get_precision(model_id),
            recall=await self.get_recall(model_id),
            f1_score=await self.get_f1(model_id),
            latency_p50=await self.get_latency_percentile(model_id, 50),
            latency_p99=await self.get_latency_percentile(model_id, 99),
            throughput=await self.get_throughput(model_id),
            error_rate=await self.get_error_rate(model_id)
        )
```

### 2. Data Agent

```python
class DataAgent:
    """
    학습 데이터 수집, 검증, 전처리
    """
    async def prepare_training_data(
        self,
        config: DataConfig
    ) -> PreparedDataset:
        # 데이터 소스에서 수집
        raw_data = await self.collect_from_sources(config.sources)

        # 데이터 품질 검증
        quality_report = await self.validate_quality(raw_data)

        if not quality_report.passed:
            await self.notify_data_issues(quality_report)
            raise DataQualityError(quality_report.issues)

        # 데이터 전처리
        processed = await self.preprocess(raw_data, config.preprocessing)

        # 학습/검증/테스트 분할
        splits = self.split_data(
            processed,
            train_ratio=config.train_ratio,
            val_ratio=config.val_ratio,
            test_ratio=config.test_ratio,
            stratify=config.stratify_column
        )

        # 데이터 버전 관리
        version = await self.version_dataset(splits, config)

        return PreparedDataset(
            train=splits.train,
            validation=splits.validation,
            test=splits.test,
            version=version,
            quality_report=quality_report,
            schema=self.extract_schema(processed)
        )

    async def validate_quality(self, data: pd.DataFrame) -> QualityReport:
        checks = []

        # 스키마 검증
        schema_check = self.validate_schema(data, self.expected_schema)
        checks.append(schema_check)

        # 결측치 검사
        missing_check = self.check_missing_values(data, threshold=0.1)
        checks.append(missing_check)

        # 이상치 검사
        outlier_check = self.detect_outliers(data)
        checks.append(outlier_check)

        # 분포 검사 (과거 데이터와 비교)
        distribution_check = await self.check_distribution_shift(data)
        checks.append(distribution_check)

        # LLM 기반 데이터 품질 분석
        llm_analysis = await self.llm.analyze(
            data_summary=data.describe().to_dict(),
            sample_rows=data.sample(10).to_dict(),
            prompt="""
            데이터 품질을 분석하세요:
            1. 명백한 이상 패턴
            2. 데이터 무결성 문제
            3. ML 학습에 부적합한 요소
            """
        )

        return QualityReport(
            checks=checks,
            passed=all(c.passed for c in checks),
            llm_analysis=llm_analysis
        )
```

### 3. Feature Agent

```python
class FeatureAgent:
    """
    피처 엔지니어링 및 피처 스토어 관리
    """
    def __init__(self):
        self.feature_store = FeatureStore()
        self.feature_registry = FeatureRegistry()

    async def engineer_features(
        self,
        data: PreparedDataset,
        config: FeatureConfig
    ) -> FeatureSet:
        features = []

        # 기존 피처 정의 로드
        existing_features = await self.feature_registry.get_features(
            config.feature_group
        )

        # 자동 피처 생성 (AutoML 스타일)
        if config.auto_feature_engineering:
            auto_features = await self.auto_engineer(data)
            features.extend(auto_features)

        # 수동 정의 피처 계산
        for feature_def in existing_features:
            feature_values = await self.compute_feature(
                data, feature_def
            )
            features.append(Feature(
                name=feature_def.name,
                values=feature_values,
                definition=feature_def
            ))

        # 피처 중요도 분석
        importance = await self.analyze_importance(features, data.train.target)

        # LLM 기반 피처 제안
        suggestions = await self.llm.suggest_features(
            current_features=[f.name for f in features],
            data_schema=data.schema,
            target=config.target_column,
            prompt="""
            현재 피처와 데이터 스키마를 분석하여:
            1. 추가로 유용할 수 있는 피처 제안
            2. 피처 조합/변환 아이디어
            3. 도메인 지식 기반 피처 추천
            """
        )

        # 피처 스토어에 저장
        feature_set = FeatureSet(
            features=features,
            importance=importance,
            suggestions=suggestions,
            version=self.generate_version()
        )

        await self.feature_store.save(feature_set)

        return feature_set

    async def auto_engineer(self, data: PreparedDataset) -> List[Feature]:
        """자동 피처 엔지니어링"""
        auto_features = []

        for column in data.train.numerical_columns:
            # 기본 변환
            auto_features.extend([
                Feature(name=f"{column}_log", values=np.log1p(data.train[column])),
                Feature(name=f"{column}_sqrt", values=np.sqrt(data.train[column])),
                Feature(name=f"{column}_squared", values=data.train[column] ** 2)
            ])

        for col1, col2 in combinations(data.train.numerical_columns, 2):
            # 상호작용 피처
            auto_features.extend([
                Feature(name=f"{col1}_x_{col2}", values=data.train[col1] * data.train[col2]),
                Feature(name=f"{col1}_div_{col2}", values=data.train[col1] / (data.train[col2] + 1e-8))
            ])

        # 날짜 기반 피처
        for column in data.train.datetime_columns:
            dt = pd.to_datetime(data.train[column])
            auto_features.extend([
                Feature(name=f"{column}_year", values=dt.year),
                Feature(name=f"{column}_month", values=dt.month),
                Feature(name=f"{column}_day", values=dt.day),
                Feature(name=f"{column}_dayofweek", values=dt.dayofweek),
                Feature(name=f"{column}_hour", values=dt.hour),
                Feature(name=f"{column}_is_weekend", values=(dt.dayofweek >= 5).astype(int))
            ])

        return auto_features
```

### 4. Training Agent

```python
class TrainingAgent:
    """
    모델 학습 및 하이퍼파라미터 최적화
    """
    def __init__(self):
        self.experiment_tracker = ExperimentTracker()

    async def train(
        self,
        feature_set: FeatureSet,
        config: TrainingConfig
    ) -> TrainingResult:
        with self.experiment_tracker.start_run(config.experiment_name):
            # 하이퍼파라미터 최적화
            if config.hyperparameter_optimization:
                best_params = await self.optimize_hyperparameters(
                    feature_set, config
                )
            else:
                best_params = config.hyperparameters

            # 분산 학습 설정
            if config.distributed:
                training_fn = self.distributed_train
            else:
                training_fn = self.local_train

            # 학습 실행
            model, metrics = await training_fn(
                feature_set=feature_set,
                params=best_params,
                config=config
            )

            # 실험 로깅
            self.experiment_tracker.log_params(best_params)
            self.experiment_tracker.log_metrics(metrics)
            self.experiment_tracker.log_model(model)

            # 학습 분석
            analysis = await self.analyze_training(model, feature_set, metrics)

            return TrainingResult(
                model=model,
                metrics=metrics,
                params=best_params,
                analysis=analysis,
                run_id=self.experiment_tracker.current_run_id
            )

    async def optimize_hyperparameters(
        self,
        feature_set: FeatureSet,
        config: TrainingConfig
    ) -> Dict:
        """Optuna 기반 하이퍼파라미터 최적화"""
        study = optuna.create_study(
            direction="maximize",
            pruner=optuna.pruners.MedianPruner()
        )

        async def objective(trial):
            params = {
                "learning_rate": trial.suggest_float("learning_rate", 1e-5, 1e-1, log=True),
                "n_estimators": trial.suggest_int("n_estimators", 100, 1000),
                "max_depth": trial.suggest_int("max_depth", 3, 10),
                "min_samples_split": trial.suggest_int("min_samples_split", 2, 20),
                "min_samples_leaf": trial.suggest_int("min_samples_leaf", 1, 10),
            }

            model = self.create_model(config.model_type, params)
            score = await self.cross_validate(model, feature_set)

            return score

        await study.optimize(objective, n_trials=config.n_trials)

        return study.best_params

    async def analyze_training(
        self,
        model: Any,
        feature_set: FeatureSet,
        metrics: Dict
    ) -> TrainingAnalysis:
        # 피처 중요도
        importance = self.get_feature_importance(model)

        # 학습 곡선 분석
        learning_curves = self.analyze_learning_curves()

        # 오버피팅 체크
        overfitting = self.check_overfitting(
            train_metrics=metrics["train"],
            val_metrics=metrics["validation"]
        )

        # LLM 기반 분석
        llm_analysis = await self.llm.analyze(
            metrics=metrics,
            feature_importance=importance,
            learning_curves=learning_curves,
            prompt="""
            모델 학습 결과를 분석하세요:
            1. 모델 성능 평가
            2. 오버피팅/언더피팅 여부
            3. 개선 가능성
            4. 프로덕션 배포 준비 상태
            """
        )

        return TrainingAnalysis(
            feature_importance=importance,
            learning_curves=learning_curves,
            overfitting_detected=overfitting,
            llm_analysis=llm_analysis
        )
```

### 5. Validation Agent

```python
class ValidationAgent:
    """
    모델 검증 및 A/B 테스트
    """
    async def validate(
        self,
        model: TrainedModel,
        config: ValidationConfig
    ) -> ValidationResult:
        validations = []

        # 1. 오프라인 검증
        offline_result = await self.offline_validation(model, config)
        validations.append(offline_result)

        if not offline_result.passed:
            return ValidationResult(
                passed=False,
                validations=validations,
                reason="오프라인 검증 실패"
            )

        # 2. 섀도우 모드 테스트
        if config.shadow_test:
            shadow_result = await self.shadow_test(
                model=model,
                duration=config.shadow_duration,
                traffic_percentage=config.shadow_traffic
            )
            validations.append(shadow_result)

            if not shadow_result.passed:
                return ValidationResult(
                    passed=False,
                    validations=validations,
                    reason="섀도우 테스트 실패"
                )

        # 3. A/B 테스트 (선택적)
        if config.ab_test:
            ab_result = await self.ab_test(
                model=model,
                baseline_model=config.baseline_model_id,
                duration=config.ab_duration,
                traffic_split=config.ab_traffic_split,
                success_metrics=config.success_metrics
            )
            validations.append(ab_result)

            if not ab_result.passed:
                return ValidationResult(
                    passed=False,
                    validations=validations,
                    reason="A/B 테스트 실패"
                )

        return ValidationResult(
            passed=True,
            validations=validations
        )

    async def shadow_test(
        self,
        model: TrainedModel,
        duration: timedelta,
        traffic_percentage: float
    ) -> ShadowTestResult:
        """섀도우 모드: 프로덕션 트래픽으로 테스트하되 결과는 사용하지 않음"""
        start_time = datetime.now()
        predictions = []
        production_predictions = []

        while datetime.now() - start_time < duration:
            # 프로덕션 트래픽 샘플링
            requests = await self.sample_production_traffic(traffic_percentage)

            for request in requests:
                # 새 모델 예측
                new_prediction = await model.predict(request.features)

                # 프로덕션 모델 예측 (이미 수행됨)
                prod_prediction = request.production_prediction

                predictions.append(new_prediction)
                production_predictions.append(prod_prediction)

            await asyncio.sleep(60)

        # 결과 비교
        comparison = self.compare_predictions(
            new=predictions,
            production=production_predictions
        )

        return ShadowTestResult(
            duration=duration,
            sample_size=len(predictions),
            comparison=comparison,
            passed=comparison.improvement > 0
        )
```

### 6. Deploy Agent

```python
class DeployAgent:
    """
    모델 배포 및 롤백 관리
    """
    async def deploy(
        self,
        model: ValidatedModel,
        config: DeployConfig
    ) -> DeploymentResult:
        # 배포 전략 선택
        strategy = self.select_strategy(config)

        if strategy == "canary":
            return await self.canary_deploy(model, config)
        elif strategy == "blue_green":
            return await self.blue_green_deploy(model, config)
        else:
            return await self.rolling_deploy(model, config)

    async def canary_deploy(
        self,
        model: ValidatedModel,
        config: DeployConfig
    ) -> DeploymentResult:
        # 모델 서빙 인프라에 배포
        serving_endpoint = await self.deploy_to_serving(
            model=model,
            replicas=config.initial_replicas,
            resources=config.resources
        )

        # 카나리 트래픽 라우팅 시작
        await self.route_traffic(
            new_endpoint=serving_endpoint,
            percentage=config.initial_canary_percentage
        )

        # 점진적 롤아웃
        for stage in config.rollout_stages:
            # 메트릭 수집
            metrics = await self.collect_metrics(
                endpoint=serving_endpoint,
                duration=stage.duration
            )

            # 성능 평가
            if not self.meets_criteria(metrics, config.success_criteria):
                # 롤백
                await self.rollback(serving_endpoint)
                return DeploymentResult(
                    status="rolled_back",
                    reason=f"성능 기준 미달: {metrics}"
                )

            # 다음 단계로 트래픽 증가
            await self.route_traffic(
                new_endpoint=serving_endpoint,
                percentage=stage.traffic_percentage
            )

        # 완전 롤아웃
        await self.route_traffic(
            new_endpoint=serving_endpoint,
            percentage=100
        )

        # 이전 버전 정리
        await self.cleanup_old_versions(keep_latest=2)

        return DeploymentResult(
            status="success",
            endpoint=serving_endpoint,
            model_version=model.version
        )
```

## 워크플로우

### Temporal 기반 ML 파이프라인

```python
@workflow.defn
class MLPipelineWorkflow:
    @workflow.run
    async def run(self, trigger: PipelineTrigger) -> PipelineResult:
        # 1. 데이터 준비
        data = await workflow.execute_activity(
            prepare_training_data,
            trigger.data_config,
            start_to_close_timeout=timedelta(hours=2)
        )

        # 2. 피처 엔지니어링
        features = await workflow.execute_activity(
            engineer_features,
            data,
            trigger.feature_config,
            start_to_close_timeout=timedelta(hours=1)
        )

        # 3. 모델 학습
        training_result = await workflow.execute_activity(
            train_model,
            features,
            trigger.training_config,
            start_to_close_timeout=timedelta(hours=4)
        )

        # 4. 모델 검증
        validation_result = await workflow.execute_activity(
            validate_model,
            training_result.model,
            trigger.validation_config,
            start_to_close_timeout=timedelta(hours=2)
        )

        if not validation_result.passed:
            return PipelineResult(
                status="validation_failed",
                validation=validation_result
            )

        # 5. 모델 레지스트리 등록
        registered_model = await workflow.execute_activity(
            register_model,
            training_result.model,
            training_result.metrics,
            start_to_close_timeout=timedelta(minutes=10)
        )

        # 6. 배포
        deployment = await workflow.execute_activity(
            deploy_model,
            registered_model,
            trigger.deploy_config,
            start_to_close_timeout=timedelta(hours=1)
        )

        # 7. 모니터링 설정
        await workflow.execute_activity(
            setup_monitoring,
            deployment,
            start_to_close_timeout=timedelta(minutes=10)
        )

        return PipelineResult(
            status="success",
            model_version=registered_model.version,
            deployment=deployment,
            metrics=training_result.metrics
        )
```

## 모니터링

### MLOps 메트릭

```python
from opentelemetry import metrics

meter = metrics.get_meter("mlops")

# 모델 성능
model_accuracy = meter.create_gauge(
    "ml.model.accuracy",
    description="모델 정확도"
)

model_latency = meter.create_histogram(
    "ml.model.inference_latency",
    description="추론 지연 시간",
    unit="ms"
)

# 파이프라인 메트릭
pipeline_duration = meter.create_histogram(
    "ml.pipeline.duration",
    description="파이프라인 실행 시간",
    unit="minutes"
)

# 드리프트 메트릭
data_drift_score = meter.create_gauge(
    "ml.drift.data_drift_score",
    description="데이터 드리프트 점수"
)
```

## 확장 포인트

1. **AutoML 통합**: 자동 모델 선택 및 앙상블
2. **페더레이티드 러닝**: 분산 데이터에서 학습
3. **모델 압축**: 엣지 배포를 위한 자동 양자화/프루닝
4. **Responsible AI**: 공정성, 설명가능성 자동 검증
