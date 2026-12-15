-- Copyright (c) 2026 - kunitoki@gmail.com
on run argv
    set projectPath to quoted form of (item 1 of argv)
    set outputPath to quoted form of ((item 2 of argv) & "/terminal.png")
    set recipe to "cd " & projectPath & " && clear && printf '\\033[3J' && PS4='$ ' && set -x && just test && set +x && sleep 8"
    tell application "Terminal"
        set demoTab to do script recipe
        set demoWindow to front window
        if tty of selected tab of demoWindow is not tty of demoTab then error "The demo window is not active."
        set bounds of demoWindow to {50, 70, 980, 430}
        set windowNumber to id of demoWindow
        repeat 60 times
            if contents of demoTab contains "Stereo gain verified:" then
                delay 0.3
                do shell script "screencapture -x -o -l " & windowNumber & " " & outputPath
                return
            end if
            delay 0.5
        end repeat
        error "The terminal test did not finish successfully."
    end tell
end run
