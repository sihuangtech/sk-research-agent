; Register only for the default current-user installer. Never write machine PATH.
!macro NSIS_HOOK_POSTINSTALL
  SetOutPath "$INSTDIR\cli"
  File /oname=secondmoon.exe "${TAURIDIR}\binaries\secondmoon-windows.exe"
  SetOutPath "$INSTDIR"
  nsExec::ExecToLog '"$INSTDIR\cli\secondmoon.exe" --register-secondmoon-path'
  Pop $0
  ${If} $0 != "0"
    DetailPrint "The secondmoon command was installed, but automatic user PATH registration failed."
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${If} ${FileExists} "$INSTDIR\cli\secondmoon.exe"
    nsExec::ExecToLog '"$INSTDIR\cli\secondmoon.exe" --unregister-secondmoon-path'
    Pop $0
    ${If} $0 != "0"
      DetailPrint "Automatic removal of the secondmoon entry from user PATH failed."
    ${EndIf}
    Delete "$INSTDIR\cli\secondmoon.exe"
    RMDir "$INSTDIR\cli"
  ${EndIf}
!macroend
