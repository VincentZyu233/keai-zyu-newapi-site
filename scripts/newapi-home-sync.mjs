#!/usr/bin/env node
// 从 New API 首页拉取公开内容，写入本仓库的只读备份页。
//
// 用法：
//   npm run newapi:home
//   NEWAPI_HOME_URL=https://example.com/api/home_page_content npm run newapi:home
//
// 说明：
// - 只走公开接口，不需要任何凭据，不连接 SSH，不读写线上数据库。
// - 本文件不含主机名、密钥或任何环境专属信息。
// - 只替换备份页中 sync:begin / sync:end 之间的正文，frontmatter 与提示块保持原样。
// - 内容无变化时不写文件，便于用 git 判断是否真的更新过。

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_URL = 'https://newapi.vincentzyu233.cn/api/home_page_content';
const PAGE = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../src/content/docs/newapi-home.mdx'
);
const BEGIN = '{/* sync:begin 此标记之间的内容由 scripts/newapi-home-sync.mjs 管理 */}';
const END = '{/* sync:end */}';

// 看起来像 HTML 的内容会让 New API 切到 HTML 渲染模式，
// 这里直接渲染成 MDX 可能构建失败，因此拒绝写入。
function looksLikeHtml(text) {
  return /<!doctype html|<html[\s>]|<head[\s>]|<body[\s>]|<style[\s>]|<script[\s>]/i.test(text);
}

function normalizeBody(text) {
  // New API 端返回的字符串直接用 \n 分隔；统一换行并压缩多余空行。
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

async function fetchContent(url) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`请求失败：HTTP ${res.status}`);
  const payload = await res.json();
  const raw = typeof payload?.data === 'string' ? payload.data : '';
  if (!raw.trim()) throw new Error('线上首页内容为空，已跳过');
  if (looksLikeHtml(raw)) {
    throw new Error('线上首页内容是 HTML，无法安全写入 MDX 备份页，请手工处理');
  }
  return normalizeBody(raw);
}

async function main() {
  if (!existsSync(PAGE)) throw new Error(`找不到备份页：${PAGE}`);

  const url = process.env.NEWAPI_HOME_URL || DEFAULT_URL;
  const body = await fetchContent(url);

  const page = await readFile(PAGE, 'utf8');
  const start = page.indexOf(BEGIN);
  const end = page.indexOf(END);
  if (start < 0 || end < 0 || end < start) {
    throw new Error('备份页缺少 sync:begin / sync:end 标记，已中止');
  }

  const head = page.slice(0, start + BEGIN.length);
  const tail = page.slice(end);
  const next = `${head}\n\n${body}\n\n${tail}`;
  if (next === page) {
    console.log('首页内容没有变化，未写入文件');
    return;
  }

  await writeFile(PAGE, next, 'utf8');
  console.log(`已更新备份页：${PAGE}`);
  console.log('请用 git diff 检查内容后再提交');
}

main().catch((err) => {
  console.error(`同步失败：${err.message}`);
  process.exit(1);
});
