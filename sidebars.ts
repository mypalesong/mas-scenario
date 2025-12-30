import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  scenarioSidebar: [
    'intro',
    {
      type: 'category',
      label: '기업 업무 자동화',
      items: [
        'enterprise/intelligent-customer-service',
        'enterprise/automated-document-processing',
        'enterprise/supply-chain-optimization',
      ],
    },
    {
      type: 'category',
      label: '소프트웨어 개발',
      items: [
        'development/ai-code-review-pipeline',
        'development/automated-testing-agent',
        'development/devops-automation',
      ],
    },
    {
      type: 'category',
      label: '데이터 분석 & AI',
      items: [
        'data-ai/real-time-analytics-dashboard',
        'data-ai/ml-pipeline-orchestration',
        'data-ai/research-assistant',
      ],
    },
    {
      type: 'category',
      label: '창작 & 콘텐츠',
      items: [
        'creative/game-npc-ecosystem',
        'creative/collaborative-storytelling',
        'creative/3d-world-builder',
      ],
    },
    {
      type: 'category',
      label: '교육 & 헬스케어',
      items: [
        'education-health/personalized-learning',
        'education-health/telemedicine-assistant',
      ],
    },
    {
      type: 'category',
      label: '스마트 시티 & IoT',
      items: [
        'smart-city/traffic-management',
        'smart-city/energy-optimization',
      ],
    },
  ],
};

export default sidebars;
