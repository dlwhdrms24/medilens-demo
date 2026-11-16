import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from './renderApp'

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('의약품 검색', () => {
  it('키가 없으면 샘플 목록으로 검색하고 샘플 표기를 붙인다', async () => {
    const { user } = renderApp('/search')
    expect(screen.getByText('샘플 목록 검색')).toBeInTheDocument()
    await user.type(screen.getByLabelText('약 이름'), '데모펜')
    await user.click(screen.getByRole('button', { name: '검색' }))
    const rows = screen.getAllByRole('button', { name: /데모펜정 500mg/ })
    expect(rows).toHaveLength(2)
    expect(screen.getAllByText(/샘플제약/).length).toBeGreaterThan(0)
    await user.click(rows[0])
    expect(screen.getByText('효능')).toBeInTheDocument()
  })

  it('연결된 개요가 없는 허가 품목은 정보 없음으로 표시한다', async () => {
    const { user } = renderApp('/search')
    await user.click(screen.getByRole('button', { name: '로사' }))
    await user.click(screen.getByRole('button', { name: /로사민정/ }))
    expect(screen.getByText(/공식 설명 정보 없음/)).toBeInTheDocument()
  })

  it('검색 결과 없음을 표시한다', async () => {
    const { user } = renderApp('/search')
    await user.type(screen.getByLabelText('약 이름'), '없는약')
    await user.click(screen.getByRole('button', { name: '검색' }))
    expect(screen.getByText(/검색 결과가 없습니다/)).toBeInTheDocument()
    expect(screen.queryByText(/조회 실패/)).not.toBeInTheDocument()
  })

  it('실시간 검색 실패와 결과 없음을 구분하고 샘플로 돌아갈 수 있다', async () => {
    vi.stubEnv('VITE_LIVE_SEARCH_ENABLED', 'true')
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ error: { code: 'upstream_error' } }, 502))
      .mockResolvedValueOnce(
        jsonResponse({
          query: '타이레놀',
          sample: false,
          otc: { status: 'ok', items: [] },
          permits: { status: 'ok', items: [] },
        }),
      )
    const { user } = renderApp('/search')
    expect(screen.queryByText('샘플 목록 검색')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('약 이름'), '타이레놀')
    await user.click(screen.getByRole('button', { name: '검색' }))
    expect(await screen.findByText(/조회 실패/)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/medilens-demo/api/medicines?q=%ED%83%80%EC%9D%B4%EB%A0%88%EB%86%80',
      expect.anything(),
    )
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText(/검색 결과가 없습니다/)).toBeInTheDocument()

    await user.clear(screen.getByLabelText('약 이름'))
    fetchMock.mockRejectedValueOnce(new TypeError('network'))
    await user.type(screen.getByLabelText('약 이름'), '데모펜')
    await user.click(screen.getByRole('button', { name: '검색' }))
    await user.click(await screen.findByRole('button', { name: '샘플 목록으로 검색' }))
    expect(screen.getAllByRole('button', { name: /데모펜정 500mg/ }).length).toBeGreaterThan(0)
    expect(screen.getByText('샘플 목록 검색')).toBeInTheDocument()
  })
})
