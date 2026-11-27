$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$taskJava = Get-ChildItem -Path '.tools/java21/*/bin/java.exe' -File
if (@($taskJava).Count -ne 1) { throw 'Prepare um runtime Java 21 local em .tools/java21 antes de executar os testes.' }
$taskCli = '.tools/test-runtime/node_modules/firebase-tools/lib/bin/firebase.js'
if (-not (Test-Path -LiteralPath $taskCli)) { throw 'Instale firebase-tools e @firebase/rules-unit-testing em .tools/test-runtime conforme a documentação.' }
$env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $taskJava.FullName)
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
$env:NODE_OPTIONS = '--use-system-ca --use-env-proxy'
$env:FIREBASE_EMULATORS_PATH = (Resolve-Path '.tools').Path + '\emulators'
$env:XDG_CONFIG_HOME = (Resolve-Path '.tools').Path + '\config'
# Nome demo explícito: sem conta, alias ou serviço de produção.
node $taskCli emulators:exec --only firestore --config firebase.emulator.json --project demo-fibrarte-tests --non-interactive 'node --test tests/firestore.rules.cjs'
exit $LASTEXITCODE
