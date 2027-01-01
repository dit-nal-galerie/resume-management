import { defineConfig } from '@playwright/test';
import base from './playwright.real-stack.config';

// A separate invocation creates a fresh run account, not the career test's account.
export default defineConfig({ ...base, testMatch: 'keywords.spec.ts' });
