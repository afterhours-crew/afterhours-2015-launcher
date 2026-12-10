; This Source Code Form is subject to the terms of the Mozilla Public
; License, v. 2.0. If a copy of the MPL was not distributed with this
; file, You can obtain one at https://mozilla.org/MPL/2.0/.

; Before games had folders of their own, the launcher kept its one server
; beside itself, with its notices in "afterhours-server". Each game's server
; now ships in games\<id>\server, so an update removes what an earlier
; version left behind. The launcher prefers the game's folder either way.
!macro NSIS_HOOK_POSTINSTALL
  Delete "$INSTDIR\Afterhours2015Server.exe"
  Delete "$INSTDIR\Afterhours.exe"
  RMDir /r "$INSTDIR\afterhours-server"
!macroend
