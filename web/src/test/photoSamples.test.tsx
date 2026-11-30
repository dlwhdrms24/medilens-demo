import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from './renderApp'

vi.mock('../data/photoSamples.json', () => ({
  default: {
    samples: [
      {
        id: 'rx-01',
        title: '감기약 약봉투',
        description: '개인정보를 가린 실제 약봉투 사진',
        image: 'samples/photos/rx-01.jpg',
        imageAlt: '개인정보를 가린 실제 약봉투 사진',
        result: {
          source: 'ocr',
          sample: true,
          model: 'test-model',
          analyzed_at: '2026-11-16T12:00:00+09:00',
          warnings: [],
          medicines: [
            {
              ocr: {
                name: '실제인식정',
                dosage_per_take: 1,
                dosage_unit: '정',
                daily_count: 3,
                days: null,
                checked_times: ['아침', '점심', '저녁'],
                meal_timing: '식후',
                guidance: null,
              },
              official: null,
              candidates: [],
            },
          ],
        },
      },
    ],
  },
}))

describe('실제 약봉투 예시', () => {
  it('업로드 없이 사전 분석한 예시를 고르고 결과를 확인한다', async () => {
    const { user } = renderApp('/scan')
    expect(screen.queryByText(/사진 선택|사진 촬영|업로드 분석/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '실제 약봉투 예시' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '가상 샘플 (예외 상황)' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /감기약 약봉투/ }))
    expect(
      await screen.findByRole('heading', { name: '인식 결과 확인' }, { timeout: 2000 }),
    ).toBeInTheDocument()
    expect(screen.getByText('실제 AI 분석 결과 · 사전 실행 (test-model)')).toBeInTheDocument()
    expect(screen.getByLabelText('약 이름')).toHaveValue('실제인식정')
    // 일수가 확인되지 않아도 기본값으로 채워 바로 등록할 수 있다.
    expect(screen.getByLabelText('복용 일수')).toHaveValue(3)
    expect(screen.getByText('원문에서 확인되지 않아 기본값을 넣었어요')).toBeInTheDocument()
    expect(screen.getByAltText('개인정보를 가린 실제 약봉투 사진').getAttribute('src')).toMatch(
      /samples\/photos\/rx-01\.jpg$/,
    )
  })
})
