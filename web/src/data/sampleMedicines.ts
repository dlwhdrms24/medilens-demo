import type { MedicineItem, MedicineSearchResult } from '../lib/types'

// 실시간 검색을 켜기 전 체험용 가상 품목. 실제 의약품 정보가 아니다.
const SOURCE = '샘플 데이터'

const overview = (efficacy: string, useMethod: string, warning: string) => ({
  efficacy,
  use_method: useMethod,
  warning,
  interaction: null,
  side_effect: null,
  storage: '실온 보관 (샘플 문구)',
})

export const SAMPLE_OTC: MedicineItem[] = [
  {
    item_seq: 'SAMPLE-0001',
    item_name: '데모펜정 500mg',
    entp_name: '샘플제약',
    source: SOURCE,
    overview: overview(
      '데모용 가상 해열·진통 설명입니다.',
      '샘플 문구: 표시된 용법을 따릅니다.',
      '실제 복용 판단에 사용하지 마세요.',
    ),
  },
  {
    item_seq: 'SAMPLE-0002',
    item_name: '샘플위정',
    entp_name: '가상약품',
    source: SOURCE,
    overview: overview(
      '데모용 가상 위장 보호 설명입니다.',
      '샘플 문구: 식전 또는 식후 지시에 따릅니다.',
      '실제 복용 판단에 사용하지 마세요.',
    ),
  },
  {
    item_seq: 'SAMPLE-0006',
    item_name: '데모비타정',
    entp_name: '데모헬스',
    source: SOURCE,
    overview: overview(
      '데모용 가상 영양 보충 설명입니다.',
      '샘플 문구: 1일 1회 복용합니다.',
      '실제 복용 판단에 사용하지 마세요.',
    ),
  },
  {
    item_seq: 'SAMPLE-0007',
    item_name: '데모시럽',
    entp_name: '샘플제약',
    source: SOURCE,
    overview: overview(
      '데모용 가상 시럽 설명입니다.',
      '샘플 문구: 흔들어서 계량컵으로 복용합니다.',
      '실제 복용 판단에 사용하지 마세요.',
    ),
  },
]

// 허가 품목(처방약 포함) 샘플. e약은요 개요가 없는 품목은 설명을 표시하지 않는다.
export const SAMPLE_PERMITS: MedicineItem[] = [
  { ...SAMPLE_OTC[0], etc_otc: '일반의약품' },
  {
    item_seq: 'SAMPLE-0004',
    item_name: '로사펜정 10mg',
    entp_name: '샘플제약',
    source: SOURCE,
    etc_otc: '전문의약품',
    overview: null,
  },
  {
    item_seq: 'SAMPLE-0005',
    item_name: '로사민정',
    entp_name: '데모헬스',
    source: SOURCE,
    etc_otc: '전문의약품',
    overview: null,
  },
  {
    item_seq: 'SAMPLE-0008',
    item_name: '가상트로캡슐',
    entp_name: '가상약품',
    source: SOURCE,
    etc_otc: '전문의약품',
    overview: null,
  },
  {
    item_seq: 'SAMPLE-0009',
    item_name: '가상슬립정',
    entp_name: '데모헬스',
    source: SOURCE,
    etc_otc: '전문의약품',
    overview: null,
  },
]

const normalize = (value: string) => value.replace(/\s+/g, '').toLowerCase()

export const searchSampleMedicines = (query: string): MedicineSearchResult => {
  const needle = normalize(query)
  const match = (item: MedicineItem) =>
    needle.length > 0 && normalize(item.item_name).includes(needle)
  return {
    query,
    sample: true,
    otc: { status: 'ok', items: SAMPLE_OTC.filter(match) },
    permits: { status: 'ok', items: SAMPLE_PERMITS.filter(match) },
  }
}

export const SAMPLE_QUERIES = ['데모펜', '샘플위', '로사', '가상']
