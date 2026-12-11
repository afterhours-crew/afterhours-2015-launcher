; This Source Code Form is subject to the terms of the Mozilla Public
; License, v. 2.0. If a copy of the MPL was not distributed with this
; file, You can obtain one at https://mozilla.org/MPL/2.0/.

; The launcher ships no game's server any more: a game's setup downloads it
; into the launcher's own folder. A server an earlier version shipped beside
; the launcher (Afterhours.exe or Afterhours2015Server.exe with its notices
; in afterhours-server, or games\<id>\server) is left for the launcher,
; which takes it over into its folder and then removes it here.
!macro NSIS_HOOK_POSTINSTALL
!macroend
