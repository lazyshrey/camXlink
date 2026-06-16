!macro NSIS_HOOK_POSTINSTALL
  ; Register the Virtual Camera DLL silently
  ExecWait 'regsvr32.exe /s "$INSTDIR\bin\virtualcam64.dll"'

  ; Rename the OBS Virtual Camera to camXlink Camera in the registry
  WriteRegStr HKCR "CLSID\{A3FCE0F5-3493-419F-958A-ABA1250EC20B}" "" "camXlink Camera"
  WriteRegStr HKLM "SOFTWARE\Classes\CLSID\{860BB310-5D01-11d0-BD3B-00A0C911CE86}\Instance\{A3FCE0F5-3493-419F-958A-ABA1250EC20B}" "FriendlyName" "camXlink Camera"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Unregister the Virtual Camera DLL silently
  ExecWait 'regsvr32.exe /u /s "$INSTDIR\bin\virtualcam64.dll"'
  
  ; Delete the custom registry name overrides just in case
  DeleteRegValue HKCR "CLSID\{A3FCE0F5-3493-419F-958A-ABA1250EC20B}" ""
  DeleteRegValue HKLM "SOFTWARE\Classes\CLSID\{860BB310-5D01-11d0-BD3B-00A0C911CE86}\Instance\{A3FCE0F5-3493-419F-958A-ABA1250EC20B}" "FriendlyName"
!macroend
