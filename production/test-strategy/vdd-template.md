# game-core VDD 模板 — 验证驱动开发

> 文档编号：PROD-TEST-002
> 用途：game-core 纯函数开发的 VDD 模板，每个 game-core Story 须遵循此模板

---

## VDD 工作流（红-绿-重构）

### 步骤 1：读 GDD 提取规则

从 GDD 章节提取函数的输入/输出契约与边缘情况。

### 步骤 2：写测试（红）

先写测试用例，此时函数未实现，测试全部失败。

### 步骤 3：实现（绿）

实现纯函数使测试通过。

### 步骤 4：重构

重构代码，测试仍通过。

### 步骤 5：覆盖率检查

确认覆盖率 ≥ 90%。

---

## 测试文件模板

```typescript
// tests/unit/game-core/<module-name>.test.ts
//
// VDD 测试文件 — <模块名>
// Story: EP-XX-YY
// GDD: GDD-X §Y
// 覆盖率目标: ≥ 90%

import { describe, it, expect } from 'vitest';
// import { functionUnderTest } from '@xiyou/game-core/<module>';

describe('<模块名> — GDD-X §Y', () => {

  describe('正常路径', () => {
    it('用例 1: <描述正常行为>', () => {
      // Arrange
      const input = ...;
      // Act
      const result = functionUnderTest(input);
      // Assert
      expect(result).toEqual(expected);
    });
  });

  describe('边缘情况', () => {
    it('边缘 1: <GDD-X §8.Y 边缘情况描述>', () => {
      // Arrange
      const input = ...; // 边缘输入
      // Act
      const result = functionUnderTest(input);
      // Assert
      expect(result).toEqual(expected);
    });
  });

  describe('不变量', () => {
    it('不变量 1: <纯函数不变量，如不修改输入>', () => {
      const input = ...;
      const inputCopy = structuredClone(input);
      functionUnderTest(input);
      expect(input).toEqual(inputCopy); // 不修改原输入
    });
  });
});
```

---

## 实现文件模板

```typescript
// packages/game-core/src/<module>/<file-name>.ts
//
// <模块描述>
// Story: EP-XX-YY
// GDD: GDD-X §Y
// 纯函数：零 IO 依赖，不修改输入

import type { /* shared 类型 */ } from '@xiyou/shared';

/**
 * <函数描述>
 * GDD-X §Y.Z
 *
 * @param param1 - <参数说明>
 * @returns <返回值说明>
 */
export function functionUnderTest(param1: Type): ReturnType {
  // 实现
}
```

---

## VDD 完成检查清单

- [ ] 测试先于实现编写（git 历史可验证）
- [ ] 正常路径全覆盖
- [ ] GDD §8 边缘情况全覆盖
- [ ] 纯函数不变量验证（不修改输入、零副作用）
- [ ] 覆盖率 ≥ 90%（`vitest run --coverage`）
- [ ] 每个 public 函数有 JSDoc + GDD 章节标注
- [ ] `pnpm typecheck` 0 error
- [ ] `pnpm lint` 0 error 0 warning
