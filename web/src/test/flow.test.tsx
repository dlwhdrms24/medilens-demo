import { screen, within, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from './renderApp'
import { STORAGE_KEY } from '../lib/storage'
import { today } from '../lib/dates'

const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')

describe('키 없이 동작하는 데모 흐름', () => {
  it('홈에서 샘플 시작과 다른 기능을 찾을 수 있다', () => {
    renderApp('/')
    expect(screen.getByRole('link', { name: /샘플로 시작/ })).toHaveAttribute('href', '/scan')
    for (const name of ['직접 입력', '의약품 검색', '복용 일정']) {
      expect(screen.getAllByRole('link', { name: new RegExp(name) }).length).toBeGreaterThan(0)
    }
    expect(screen.queryByRole('link', { name: /내 사진으로 분석/ })).not.toBeInTheDocument()
  })

  it('예시 약봉투 → 결과 확인 → 일정 등록 → 복용 체크가 입력 없이 끝까지 되고 새로고침 후 복원된다', async () => {
    const { user, unmount } = renderApp('/scan')
    expect(screen.queryByText(/가상 샘플|가상 문서/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /복약안내문 예시/ }))
    expect(
      await screen.findByRole('heading', { name: '인식 결과 확인' }, { timeout: 2000 }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByLabelText('약 이름').map((input) => (input as HTMLInputElement).value),
    ).toEqual([
      '알마겔정',
      '슈가메트서방정5/1000밀리그램',
      '듀비메트서방정0.5/1000밀리그램',
      '경동아스피린장용정',
      '리피토정10밀리그램',
      '애니코프캡슐300밀리그램',
      '다이크로짇정',
      '소론도정',
    ])
    // 원문의 '횟수 6'을 데모에서 하루 3회로 바꿨다는 사실을 알린다.
    expect(
      screen.getByText(/원문에 인쇄된 횟수.6회.와 달리, 체험하기 쉽도록 하루 3회로/),
    ).toBeInTheDocument()
    // 등록 전에는 저장되지 않고, 확인 체크박스 없이 바로 등록할 수 있다.
    expect(stored()).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /원문과 비교해 확인/ })).not.toBeInTheDocument()
    expect(screen.getByText(/^바로 등록할 수 있습니다/)).toBeInTheDocument()

    // 필요하면 값을 고칠 수도 있다.
    const firstDays = screen.getAllByLabelText('복용 일수')[0]
    await user.clear(firstDays)
    await user.type(firstDays, '5')
    await user.click(screen.getByRole('button', { name: /8개 약 일정 등록/ }))

    expect(await screen.findByRole('heading', { name: '복용 일정' })).toBeInTheDocument()
    expect(screen.getByText('8개 약을 일정에 등록했습니다.')).toBeInTheDocument()
    const saved = stored()
    expect(saved.medications).toHaveLength(8)
    expect(saved.medications[0]).toMatchObject({
      name: '알마겔정',
      days: 5,
      dailyCount: 3,
      origin: 'sample',
      startDate: today(),
    })
    expect(saved.medications[0].times).toEqual(['08:00', '12:30', '18:30'])
    // 사진·미확인 결과는 저장하지 않는다.
    expect(JSON.stringify(saved)).not.toMatch(/jpg|blob:|ocr|candidates/)

    const doses = screen.getAllByRole('checkbox')
    await user.click(doses[0])
    expect(Object.keys(stored().checks)).toHaveLength(1)

    unmount()
    renderApp('/schedule')
    expect(screen.getByText('등록한 약 8개')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked()
  })

  it('자동으로 고른 이름 후보는 다른 후보로 바꿀 수 있고, 빼고 싶은 약은 제외한다', async () => {
    const { user } = renderApp('/scan')
    await user.click(screen.getByRole('button', { name: /복약안내문 예시/ }))
    await screen.findByRole('heading', { name: '인식 결과 확인' }, { timeout: 2000 })
    expect(screen.getAllByText(/가장 비슷한 후보로 채웠어요/)).toHaveLength(3)
    expect(
      screen.getByRole('button', { name: /^듀비메트서방정0.5\/1000밀리그램/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /^듀비메트서방정0.25\/750밀리그램/ }))
    expect(screen.getAllByText(/가장 비슷한 후보로 채웠어요/)).toHaveLength(2)

    const include = screen.getAllByLabelText('일정에 포함')
    for (const index of [0, 1, 3, 4, 5, 6, 7]) await user.click(include[index])
    await user.click(screen.getByRole('button', { name: /1개 약 일정 등록/ }))
    await screen.findByRole('heading', { name: '복용 일정' })
    expect(stored().medications).toEqual([
      expect.objectContaining({ name: '듀비메트서방정0.25/750밀리그램', days: 3 }),
    ])
  })

  it('복용 시간은 사용자가 선택해야 한다 (직접 입력)', async () => {
    const { user } = renderApp('/manual')
    await user.type(screen.getByLabelText('약 이름'), '내가 입력한 약')
    await user.type(screen.getByLabelText('하루 횟수'), '2')
    await user.type(screen.getByLabelText('복용 일수'), '3')
    await user.click(screen.getByRole('button', { name: /1개 약 일정 등록/ }))
    expect(screen.getByText('하루 횟수만큼 복용 시간을 선택하세요.')).toBeInTheDocument()
    expect(stored()).toBeNull()

    await user.click(screen.getByRole('button', { name: '아침 08:00' }))
    await user.type(screen.getByLabelText('2번째 복용 시간'), '2100')
    await user.click(screen.getByRole('button', { name: /1개 약 일정 등록/ }))
    await screen.findByRole('heading', { name: '복용 일정' })
    expect(stored().medications[0]).toMatchObject({
      name: '내가 입력한 약',
      origin: 'manual',
      times: ['08:00', '21:00'],
    })
  })

  it('새로고침으로 미확인 결과 화면에 들어오면 다시 선택하도록 안내한다', () => {
    renderApp('/review')
    expect(screen.getByRole('heading', { name: '확인할 인식 결과가 없습니다' })).toBeInTheDocument()
  })
})

describe('복용 일정 관리', () => {
  const seed = () =>
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        medications: [
          {
            id: 'm1',
            name: '데모펜정 500mg',
            dosage: 1,
            unit: '정',
            dailyCount: 2,
            days: 3,
            times: ['08:00', '18:30'],
            startDate: today(),
            mealTiming: '식후',
            guidance: '',
            origin: 'sample',
            itemSeq: null,
            createdAt: new Date().toISOString(),
          },
        ],
        checks: { [`m1|${today()}|08:00`]: new Date().toISOString() },
      }),
    )

  it('수정하면 사라진 시간의 체크 기록을 정리한다', async () => {
    seed()
    const { user } = renderApp('/schedule')
    await user.click(screen.getByRole('button', { name: '데모펜정 500mg 수정' }))
    await user.click(screen.getByRole('button', { name: '아침 08:00' }))
    await user.click(screen.getByRole('button', { name: '점심 12:30' }))
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(stored().medications[0].times).toEqual(['12:30', '18:30'])
    expect(stored().checks).toEqual({})
  })

  it('삭제와 데모 데이터 초기화', async () => {
    seed()
    const { user } = renderApp('/schedule')
    await user.click(screen.getByRole('button', { name: '데모 데이터 초기화' }))
    expect(screen.getByText(/모두 삭제됩니다/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '모두 삭제' }))
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(screen.getByRole('heading', { name: '등록된 일정이 없습니다' })).toBeInTheDocument()
  })

  it('개별 약 삭제는 확인 후 진행한다', async () => {
    seed()
    const { user } = renderApp('/schedule')
    await user.click(screen.getByRole('button', { name: '데모펜정 500mg 삭제' }))
    const confirmBox = screen.getByText('이 약의 일정과 체크 기록을 삭제할까요?').parentElement!
    await user.click(within(confirmBox).getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(stored().medications).toHaveLength(0))
    expect(stored().checks).toEqual({})
  })

  it('손상된 저장 데이터는 무시한다', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')
    renderApp('/schedule')
    expect(screen.getByRole('heading', { name: '등록된 일정이 없습니다' })).toBeInTheDocument()
  })
})
