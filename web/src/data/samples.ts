import type { ScanResult } from '../lib/types'
import photoSamples from './photoSamples.json'

export interface SampleEnvelope {
  id: string
  title: string
  description: string
  image: string
  imageAlt: string
  result: ScanResult
}

// 실제 약봉투 예시: tools/analyze_samples.py가 OpenAI로 미리 분석해 photoSamples.json에 기록한다.
// 방문자 요청마다 AI를 호출하지 않으므로 운영 서버에는 키가 필요 없다.
export const PHOTO_SAMPLES = (photoSamples.samples as SampleEnvelope[]).map((sample) => ({
  ...sample,
  result: { ...sample.result, sample: true },
}))

const SAMPLE_SOURCE = '샘플 데이터'

// 가상 샘플은 데모용으로 새로 만든 문서다. 약 이름·약국·환자 정보는 실제와 무관하다.
// 값 누락·이름 후보·다단 배열 같은 예외 상황을 보여 준다.
export const VIRTUAL_SAMPLES: SampleEnvelope[] = [
  {
    id: 'basic',
    title: '기본 약봉투',
    description: '3가지 약 · 하루 3회 · 3일분. 모든 값이 인식된 경우',
    image: 'samples/envelope-basic.svg',
    imageAlt: '가상의 약국에서 발행한 샘플 약봉투. 약 3종과 아침·점심·저녁 체크가 인쇄되어 있다.',
    result: {
      source: 'sample',
      sample: true,
      warnings: [],
      medicines: [
        {
          ocr: {
            name: '데모펜정 500mg',
            dosage_per_take: 1,
            dosage_unit: '정',
            daily_count: 3,
            days: 3,
            checked_times: ['아침', '점심', '저녁'],
            meal_timing: '식후',
            guidance: '식후 30분',
          },
          official: {
            item_seq: 'SAMPLE-0001',
            item_name: '데모펜정 500mg',
            entp_name: '샘플제약',
            source: SAMPLE_SOURCE,
          },
          candidates: [],
        },
        {
          ocr: {
            name: '샘플위정',
            dosage_per_take: 1,
            dosage_unit: '정',
            daily_count: 3,
            days: 3,
            checked_times: ['아침', '점심', '저녁'],
            meal_timing: '식후',
            guidance: '',
          },
          official: {
            item_seq: 'SAMPLE-0002',
            item_name: '샘플위정',
            entp_name: '가상약품',
            source: SAMPLE_SOURCE,
          },
          candidates: [],
        },
        {
          ocr: {
            name: '가상트로캡슐',
            dosage_per_take: 1,
            dosage_unit: '캡슐',
            daily_count: 2,
            days: 3,
            checked_times: ['아침', '저녁'],
            meal_timing: '식후',
            guidance: '졸음이 올 수 있음',
          },
          official: null,
          candidates: [],
        },
      ],
    },
  },
  {
    id: 'partial',
    title: '일부 값이 가려진 약봉투',
    description: '도장에 가려진 복용 일수와 비슷한 약 이름 후보를 확인하는 경우',
    image: 'samples/envelope-partial.svg',
    imageAlt: '도장이 복용 일수와 약 이름 일부를 가린 샘플 약봉투.',
    result: {
      source: 'sample',
      sample: true,
      warnings: ['일부 글자가 도장에 가려져 확인이 필요합니다.'],
      medicines: [
        {
          ocr: {
            name: '로사펜정',
            dosage_per_take: 1,
            dosage_unit: '정',
            daily_count: 2,
            days: null,
            checked_times: ['아침', '저녁'],
            meal_timing: '식후',
            guidance: '',
          },
          official: null,
          candidates: [
            {
              item_seq: 'SAMPLE-0004',
              item_name: '로사펜정 10mg',
              entp_name: '샘플제약',
              source: SAMPLE_SOURCE,
            },
            {
              item_seq: 'SAMPLE-0005',
              item_name: '로사민정',
              entp_name: '데모헬스',
              source: SAMPLE_SOURCE,
            },
          ],
        },
        {
          ocr: {
            name: '데모시럽',
            dosage_per_take: 5,
            dosage_unit: 'mL',
            daily_count: null,
            days: null,
            checked_times: [],
            meal_timing: null,
            guidance: '흔들어서 복용',
          },
          official: null,
          candidates: [],
        },
      ],
    },
  },
  {
    id: 'columns',
    title: '2단 배열 약봉투',
    description: '약이 두 열로 나뉘고 자기 전 복용이 포함된 경우',
    image: 'samples/envelope-columns.svg',
    imageAlt: '약 4종이 두 열로 배열된 샘플 약봉투. 자기 전 복용 표시가 포함되어 있다.',
    result: {
      source: 'sample',
      sample: true,
      warnings: [],
      medicines: [
        {
          ocr: {
            name: '데모펜정 500mg',
            dosage_per_take: 1,
            dosage_unit: '정',
            daily_count: 2,
            days: 5,
            checked_times: ['아침', '저녁'],
            meal_timing: '식후',
            guidance: '',
          },
          official: {
            item_seq: 'SAMPLE-0001',
            item_name: '데모펜정 500mg',
            entp_name: '샘플제약',
            source: SAMPLE_SOURCE,
          },
          candidates: [],
        },
        {
          ocr: {
            name: '샘플위정',
            dosage_per_take: 1,
            dosage_unit: '정',
            daily_count: 2,
            days: 5,
            checked_times: ['아침', '저녁'],
            meal_timing: '식전',
            guidance: '식전 30분',
          },
          official: {
            item_seq: 'SAMPLE-0002',
            item_name: '샘플위정',
            entp_name: '가상약품',
            source: SAMPLE_SOURCE,
          },
          candidates: [],
        },
        {
          ocr: {
            name: '가상슬립정',
            dosage_per_take: 0.5,
            dosage_unit: '정',
            daily_count: 1,
            days: 5,
            checked_times: ['취침전'],
            meal_timing: null,
            guidance: '자기 전 복용',
          },
          official: null,
          candidates: [],
        },
        {
          ocr: {
            name: '데모비타정',
            dosage_per_take: 1,
            dosage_unit: '정',
            daily_count: 1,
            days: 5,
            checked_times: ['아침'],
            meal_timing: '식후',
            guidance: '',
          },
          official: {
            item_seq: 'SAMPLE-0006',
            item_name: '데모비타정',
            entp_name: '데모헬스',
            source: SAMPLE_SOURCE,
          },
          candidates: [],
        },
      ],
    },
  },
]

export const SAMPLES: SampleEnvelope[] = [...PHOTO_SAMPLES, ...VIRTUAL_SAMPLES]
