; =============================================================================
; Quite Windows Custom NSIS Macro Script
; Clean installation, version display, user data management, and running check
; =============================================================================

!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "WordFunc.nsh"

; -----------------------------------------------------------------------------
; 1. Custom Pre-Initialization (Detect running process, existing installation)
; -----------------------------------------------------------------------------
!macro customInit
  ; 1. Check if Quite.exe is running
  ${nsProcess::FindProcess} "Quite.exe" $R0
  ${If} $R0 == 0
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION \
      "Quite is currently running.$\r$\nPlease close Quite before continuing with the installation." \
      IDOK retryProcess
    Quit

    retryProcess:
    ${nsProcess::KillProcess} "Quite.exe" $R0
    Sleep 1000
  ${EndIf}

  ; 2. Detect existing installation in Registry
  ReadRegStr $R2 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Quite" "DisplayVersion"
  ReadRegStr $R3 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Quite" "InstallLocation"

  ${If} $R2 == ""
    ReadRegStr $R2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Quite" "DisplayVersion"
    ReadRegStr $R3 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Quite" "InstallLocation"
  ${EndIf}

  ${If} $R2 != ""
    ${If} $R3 != ""
      StrCpy $INSTDIR $R3
    ${EndIf}

    ; Version check: prevent accidental downgrade
    ${VersionCompare} "$R2" "${VERSION}" $R1
    ${If} $R1 == 1
      MessageBox MB_OK|MB_ICONSTOP \
        "A newer version of Quite ($R2) is already installed.$\r$\nDowngrading to version ${VERSION} is not permitted."
      Quit
    ${EndIf}
  ${EndIf}
!macroend

; -----------------------------------------------------------------------------
; 2. Custom Welcome / Header Title to prominently display Version
; -----------------------------------------------------------------------------
!macro customHeader
  !define MUI_WELCOMEPAGE_TITLE "Welcome to Quite v${VERSION} Setup"
  !define MUI_FINISHPAGE_TITLE "Quite v${VERSION} Installed Successfully"
!macroend

; -----------------------------------------------------------------------------
; 3. Dedicated Clean Installation Page (Placed directly after Path Selection)
; -----------------------------------------------------------------------------
!macro customPageAfterChangeDir
  Var CleanInstallCheckbox
  Var CleanInstallLabel

  Page custom PageCleanInstall PageCleanInstallLeave

  Function PageCleanInstall
    !insertmacro MUI_HEADER_TEXT "Clean installation" "Choose whether to reset existing application data."
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}

    ; Checkbox: Clean installation (Default: Unchecked)
    ${NSD_CreateCheckbox} 0 20u 100% 12u "Clean installation"
    Pop $CleanInstallCheckbox
    ${NSD_Uncheck} $CleanInstallCheckbox

    ; Simplified explanation underneath
    ${NSD_CreateLabel} 12u 36u 95% 24u "Deletes your old chat history, settings, and app data to start fresh."
    Pop $CleanInstallLabel

    nsDialogs::Show
  FunctionEnd

  Function PageCleanInstallLeave
    ${NSD_GetState} $CleanInstallCheckbox $0
    ${If} $0 == ${BST_CHECKED}
      ; Switch to current user context so $APPDATA / $LOCALAPPDATA resolve to
      ; C:\Users\<user>\AppData instead of C:\ProgramData
      SetShellVarContext current
      RMDir /r "$APPDATA\quite"
      RMDir /r "$APPDATA\Quite"
      RMDir /r "$LOCALAPPDATA\quite"
      RMDir /r "$LOCALAPPDATA\Quite"
      RMDir /r "$LOCALAPPDATA\quite-updater"
      RMDir /r "$LOCALAPPDATA\Quite-updater"
      ${if} $installMode == "all"
        SetShellVarContext all
      ${endif}
    ${EndIf}
  FunctionEnd
!macroend

; -----------------------------------------------------------------------------
; 4. Directory Validation: Prevent root drive selection
; -----------------------------------------------------------------------------
!macro customCheckDirectory
  StrLen $0 $INSTDIR
  ${If} $0 <= 3
    MessageBox MB_OK|MB_ICONEXCLAMATION "Please select a subfolder (e.g. C:\Program Files\Quite) rather than a bare root drive."
    Abort
  ${EndIf}
!macroend

; -----------------------------------------------------------------------------
; 5. Post-Install Registration: Register DisplayVersion and InstallLocation
; -----------------------------------------------------------------------------
!macro customInstall
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Quite" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Quite" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Quite" "Publisher" "Quite"
!macroend

; -----------------------------------------------------------------------------
; 6. Uninstaller Cleanup (Silent, no popups)
; -----------------------------------------------------------------------------
!macro customUnInstall
  SetShellVarContext current
  RMDir /r "$APPDATA\quite"
  RMDir /r "$APPDATA\Quite"
  RMDir /r "$LOCALAPPDATA\quite"
  RMDir /r "$LOCALAPPDATA\Quite"
  RMDir /r "$LOCALAPPDATA\quite-updater"
  RMDir /r "$LOCALAPPDATA\Quite-updater"
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}
!macroend
