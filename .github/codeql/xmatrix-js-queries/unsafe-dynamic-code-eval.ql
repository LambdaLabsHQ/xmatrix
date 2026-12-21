/**
 * @name Dynamic code evaluation in shipped JavaScript/TypeScript
 * @description Direct eval() or Function constructor calls are forbidden in shipped xMatrix code (guardrail P0#2).
 * @kind problem
 * @problem.severity error
 * @security-severity 8.5
 * @precision high
 * @id xmatrix/js-unsafe-dynamic-code-eval
 * @tags security
 *       xmatrix
 *       external/cwe/cwe-95
 */

import javascript

from InvokeExpr invoke
where
  not invoke.getFile().getRelativePath().matches("packages/hub/src/vendor/%") and
  not invoke.getFile().getRelativePath().matches("apps/chrome-extension/snapshot/playwright/%") and
  (
    invoke.getCalleeName() = "eval"
    or
    invoke.getCalleeName() = "Function"
  )
select invoke, "Dynamic code evaluation via eval/Function is forbidden in shipped code."
