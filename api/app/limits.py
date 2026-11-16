"""요청 제한.

- 실시간 검색에 IP별 분당 제한을 FastAPI에서 적용한다.
- REDIS_URL이 없으면 프로세스 메모리를 사용하므로 워커 1개로 운영한다.
  다중 프로세스로 운영할 때는 REDIS_URL을 설정해 카운터를 공유한다.
"""

from __future__ import annotations

import asyncio
import time
from collections import defaultdict
from typing import Protocol

from .errors import ApiError


class CounterStore(Protocol):
    async def hit(self, key: str, window_seconds: int) -> int:
        """key의 현재 창(window) 카운트를 1 올리고 증가 후 값을 반환한다."""


class MemoryCounterStore:
    def __init__(self) -> None:
        self._counts: dict[str, tuple[float, int]] = defaultdict(lambda: (0.0, 0))
        self._lock = asyncio.Lock()

    async def hit(self, key: str, window_seconds: int) -> int:
        async with self._lock:
            now = time.monotonic()
            expires, count = self._counts[key]
            if now >= expires:
                expires, count = now + window_seconds, 0
            count += 1
            self._counts[key] = (expires, count)
            if len(self._counts) > 50_000:
                self._counts = defaultdict(
                    lambda: (0.0, 0), {k: v for k, v in self._counts.items() if v[0] > now}
                )
            return count


class RedisCounterStore:
    def __init__(self, url: str) -> None:
        from redis import asyncio as redis_asyncio

        self._redis = redis_asyncio.from_url(url)

    async def hit(self, key: str, window_seconds: int) -> int:
        full_key = f"medilens-demo:{key}"
        async with self._redis.pipeline(transaction=True) as pipe:
            pipe.incr(full_key)
            pipe.expire(full_key, window_seconds, nx=True)
            count, _ = await pipe.execute()
        return int(count)


class Limiter:
    def __init__(self, store: CounterStore) -> None:
        self.store = store

    async def check_rate(self, scope: str, ip: str, limit: int, window_seconds: int) -> None:
        if limit <= 0:
            return
        bucket = int(time.time() // window_seconds)
        count = await self.store.hit(f"{scope}:{ip}:{window_seconds}:{bucket}", window_seconds)
        if count > limit:
            raise ApiError(429, "rate_limited", retry_after=window_seconds)


def build_store(redis_url: str) -> CounterStore:
    return RedisCounterStore(redis_url) if redis_url else MemoryCounterStore()
