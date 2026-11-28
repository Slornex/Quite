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
; 3. Custom Page: Installation Mode & Clean Installation Option
; -----------------------------------------------------------------------------
Page custom PageInstallOptions PageInstallOptionsLeave

Function PageInstallOptions
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "Configure installation options for Quite v${VERSION} on your system:"
  Pop $1

  ; Checkbox: Perform Clean Installation (Default: Unchecked)
  ${NSD_CreateCheckbox} 0 28u 100% 12u "Perform Clean Installation (reset user data, cache, and existing files)"
  Pop $2
  ${NSD_Uncheck} $2

  ${NSD_CreateLabel} 0 44u 100% 36u "If checked, any previous conversations, local settings, and temporary app data in %APPDATA%\Quite will be completely erased prior to installation. External user files are never touched."
  Pop $3

  nsDialogs::Show
FunctionEnd

Function PageInstallOptionsLeave
  ${NSD_GetState} $2 $0
  ${If} $0 == ${BST_CHECKED}
    ; Clean installation selected: safely wipe previous profile data
    RMDir /r "$APPDATA\Quite"
    RMDir /r "$LOCALAPPDATA\Quite"
  ${EndIf}
FunctionEnd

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
; 6. Uninstaller Data Prompt (Strictly within Quite's managed scope)
; -----------------------------------------------------------------------------
!macro customUnInstall
  MessageBox MB_YESNO|MB_ICONQUESTION \
    "Do you also want to remove Quite application settings, chat history, and database?" \
    IDNO skip_wipe
  RMDir /r "$APPDATA\Quite"
  RMDir /r "$LOCALAPPDATA\Quite"
  skip_wipe:
!macroend
