import { describe, expect, it } from 'vitest'
import photoSamples from '../data/photoSamples.json'
import { bestCandidate, fromExtracted, isValidDraft, commonDays } from '../lib/draft'
import type { ExtractedMedicine } from '../lib/types'

const medicines = photoSamples.samples[0].result.medicines as ExtractedMedicine[]

describe('실제 약봉투 분석 결과 자동 채우기', () => {
  it('잘린 이름은 원문과 가장 비슷한 후보를 고른다', () => {
    const byOcr = (name: string) =>
      medicines.find((medicine) => medicine.ocr.name?.startsWith(name))!
    const pick = (name: string) => {
      const medicine = byOcr(name)
      return bestCandidate(medicine.ocr.name, medicine.candidates)?.item_name
    }
    expect(pick('슈가메트')).toBe('슈가메트서방정5/1000밀리그램')
    expect(pick('두비메트')).toBe('듀비메트서방정0.5/1000밀리그램')
    expect(pick('에니코프')).toMatch(/^애니코프캡슐300밀리그램/)
  })

  it('예시의 모든 약이 입력 없이 바로 등록 가능한 상태가 된다', () => {
    const drafts = medicines.map((medicine) => fromExtracted(medicine, commonDays(medicines)))
    expect(drafts.every(isValidDraft)).toBe(true)
    for (const draft of drafts) expect(draft.times).toHaveLength(Number(draft.dailyCount))
  })

  it('체크된 시간대가 있으면 그대로 쓰고, 모자라면 기본 시간으로 채운다', () => {
    const base: ExtractedMedicine = {
      ocr: {
        name: '테스트정',
        dosage_per_take: 1,
        dosage_unit: '정',
        daily_count: 3,
        days: 5,
        checked_times: ['자기 전'],
        meal_timing: null,
        guidance: null,
      },
      official: null,
      candidates: [],
    }
    const draft = fromExtracted(base)
    expect(draft.times).toEqual(['08:00', '12:30', '22:00'])
    expect(draft.autoTimes).toBe(true)
    expect(fromExtracted({ ...base, ocr: { ...base.ocr, daily_count: 1 } }).times).toEqual([
      '22:00',
    ])
  })

  it('가려진 값은 기본값으로 채우고 무엇을 채웠는지 남긴다', () => {
    const covered: ExtractedMedicine = {
      ocr: {
        name: '데모시럽',
        dosage_per_take: null,
        dosage_unit: 'mL',
        daily_count: null,
        days: null,
        checked_times: [],
        meal_timing: null,
        guidance: null,
      },
      official: null,
      candidates: [],
    }
    const draft = fromExtracted(covered, 7)
    expect(draft).toMatchObject({
      dosage: '1',
      dailyCount: '1',
      days: '7',
      times: ['08:00'],
      autoTimes: true,
    })
    expect(draft.missing).toEqual(['dosage', 'dailyCount', 'days'])
    expect(isValidDraft(draft)).toBe(true)
    expect(commonDays([covered])).toBe(3)
  })
})

describe('데모용 하루 횟수 조정', () => {
  it('AI 분석 원본은 그대로 두고 화면에 넘길 값만 바꾼다', async () => {
    const { PHOTO_SAMPLES } = await import('../data/samples')
    const sample = PHOTO_SAMPLES[0]
    expect(sample.result.medicines.every(({ ocr }) => ocr.daily_count === 3)).toBe(true)
    expect(sample.result.warnings).toContain(
      '원문에 인쇄된 횟수(6회)와 달리, 체험하기 쉽도록 하루 3회로 바꿔 채웠습니다.',
    )
    expect(medicines.every(({ ocr }) => ocr.daily_count === 6)).toBe(true)
  })
})
