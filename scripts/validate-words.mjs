#!/usr/bin/env node
/**
 * @deprecated 後方互換用のラッパー。
 * 実装は scripts/validate.mjs に移した。npm scripts も validate.mjs を呼ぶ。
 * 外部の CI や手順書が古いパスを参照していても壊れないように残している。
 */
import './validate.mjs';
