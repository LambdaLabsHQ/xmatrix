/**
 * @name Secret or credential value passed to console logging
 * @description Passing secret, token, password, or private key values to console logging violates xMatrix guardrail P0#2.
 * @kind problem
 * @problem.severity error
 * @security-severity 7.5
 * @precision high
 * @id xmatrix/js-secret-value-logged
 * @tags security
 *       xmatrix
 *       external/cwe/cwe-532
 */

import javascript

bindingset[name]
private predicate looksLikeSecretName(string name) {
  name.regexpMatch("(?i).*(secret|private_?key|api_?key|access_?token|refresh_?token|bearer_?token|password|passwd|credential_?value).*") and
  not name.regexpMatch("(?i).*(sha256|hash|digest|id|alias|name|count|len|length|present|exists|configured|required|missing|expired|invalid|status|kind|type|header|env|key_name|secret_name|token_kind|redacted|masked).*")
}

from CallExpr call, Expr arg, string name
where
  exists(PropAccess callee |
    callee = call.getCallee() and
    callee.getBase().(GlobalVarAccess).getName() = "console" and
    callee.getPropertyName() in ["log", "info", "warn", "error", "debug"]
  ) and
  arg = call.getAnArgument() and
  (
    name = arg.(VarAccess).getName()
    or
    name = arg.(PropAccess).getPropertyName()
  ) and
  looksLikeSecretName(name)
select arg, "Potential secret or credential value '" + name + "' passed directly to console logging."
