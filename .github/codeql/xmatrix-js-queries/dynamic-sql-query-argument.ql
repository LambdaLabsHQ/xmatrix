/**
 * @name Dynamic string construction passed directly to SQL query
 * @description SQL queries must use parameterized placeholders ($1, $2, ...) instead of string concatenation or template interpolation.
 * @kind problem
 * @problem.severity error
 * @security-severity 8.8
 * @precision high
 * @id xmatrix/js-dynamic-sql-query-argument
 * @tags security
 *       xmatrix
 *       external/cwe/cwe-89
 */

import javascript

from MethodCallExpr call, Expr sqlArg
where
  call.getMethodName() = "query" and
  sqlArg = call.getArgument(0) and
  not call.getFile().getRelativePath().matches("packages/db/src/client.ts") and
  not call.getFile().getRelativePath().matches("packages/db/scripts/%") and
  (
    sqlArg instanceof AddExpr
    or
    exists(TemplateLiteral tpl |
      tpl = sqlArg and
      tpl.getNumElement() > 1
    )
  )
select sqlArg, "Dynamic SQL string passed to .query(); use bound parameters instead."
