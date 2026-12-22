///|
pub(all) struct MbtStringPair {
  key : String
  value : String
}

///|
pub(all) struct MbtConnectorAuthCapability {
  id : String
  label : String
  description : String
  scopes : FixedArray[String]
}

///|
pub(all) struct MbtConnectorAuth {
  authType : String
  scopes : FixedArray[String]
  secretRefs : FixedArray[String]
  capabilities : FixedArray[MbtConnectorAuthCapability]?
}

///|
pub(all) struct MbtConnectorMetadataField {
  id : String
  label : String
  description : String
  required : Bool
  placeholder : String?
  pattern : String?
  valueType : String?
  maxItems : Int?
  itemMaxLength : Int?
}

///|
pub(all) struct MbtConnectorOAuth {
  authorizeUrl : String
  tokenUrl : String
  scopes : FixedArray[String]
  scopeSeparator : String?
  tokenRequest : String?
  clientAuth : String?
  pkce : String?
  stateLimit : Int?
  tokenField : String
  extraAuthorizeParams : FixedArray[MbtStringPair]?
  flow : String?
}

///|
pub(all) struct MbtConnectorCredential {
  id : String
  label : String
  description : String
  generated : Bool
  managed : Bool
  required : Bool
  signIn : String?
  plain : Bool
  verify : String?
}

///|
pub(all) struct MbtConnectorEventSource {
  label : String
  description : String
  pattern : String
  placeholder : String
}

///|
pub(all) struct MbtConnectorEventFeature {
  id : String
  label : String
  description : String
}

///|
pub(all) struct MbtConnectorEvents {
  ingressDisabled : Bool
  singleSource : String?
  source : MbtConnectorEventSource
  features : FixedArray[MbtConnectorEventFeature]
  defaultFeatures : FixedArray[String]
}

///|
pub(all) struct MbtCompletionLeafArgument {
  id : String
  label : String
  source : String
  trailingDelimiter : String?
}

///|
pub(all) struct MbtCompletionArgument {
  id : String
  label : String
  source : String
  trailingDelimiter : String?
  next : MbtCompletionLeafArgument?
}

///|
pub(all) struct MbtConnectorActionCompletion {
  trailingDelimiter : String?
  arguments : MbtCompletionArgument?
}

///|
pub(all) struct MbtConnectorAction {
  id : String
  label : String
  description : String
  requiredCapabilities : FixedArray[String]?
  effect : String?
  resultPreview : String?
  usage : String?
  completion : MbtConnectorActionCompletion?
}

///|
pub(all) struct MbtConnectorManifest {
  id : String
  builtIn : Bool
  name : String
  kind : String
  status : String
  description : String
  defaultPermission : String?
  resultRetentionDays : Int?
  resultPreview : String?
  auth : MbtConnectorAuth
  connectionMetadata : FixedArray[MbtConnectorMetadataField]?
  oauth : MbtConnectorOAuth?
  credentials : FixedArray[MbtConnectorCredential]?
  events : MbtConnectorEvents?
  actions : FixedArray[MbtConnectorAction]
}
