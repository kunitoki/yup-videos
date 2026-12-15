-- Copyright (c) 2026 - kunitoki@gmail.com
local dir = assert(os.getenv("YUP_VIDEO_RUN"))
local function signal(name, text)
    local file = assert(io.open(dir .. "/" .. name, "w"))
    file:write(text)
    file:close()
end

local function run()
    assert(reaper.GetResourcePath() == dir .. "/profile", "Unexpected REAPER profile")
    assert(reaper.CountTracks(0) == 0, "Expected an empty project")
    reaper.GetSetProjectInfo(0, "PROJECT_SRATE", 48000, true)
    reaper.GetSetProjectInfo(0, "PROJECT_SRATE_USE", 1, true)
    assert(reaper.InsertMedia(dir .. "/loop.wav", 1) > 0, "Loop import failed")
    local track = assert(reaper.GetTrack(0, 0))
    reaper.GetSetMediaTrackInfo_String(track, "P_NAME", "StereoGain / Stereo", true)
    local fx = reaper.TrackFX_AddByName(track, "VST3: StereoGain", false, -1)
    assert(fx >= 0, "StereoGain not found in isolated VST3 path")
    local ok, path = reaper.TrackFX_GetNamedConfigParm(track, fx, "fx_ident")
    assert(ok and path:find(dir .. "/plugins/StereoGain.vst3", 1, true), "Unexpected FX: " .. tostring(path))
    reaper.GetSetProjectInfo_String(0, "RENDER_FILE", dir, true)
    reaper.GetSetProjectInfo(0, "RENDER_BOUNDSFLAG", 1, true)
    reaper.GetSetProjectInfo(0, "RENDER_SRATE", 48000, true)
    reaper.GetSetProjectInfo(0, "RENDER_TAILFLAG", 0, true)
    local gain
    for index = 0, reaper.TrackFX_GetNumParams(track, fx) - 1 do
        local _, label = reaper.TrackFX_GetParamName(track, fx, index, "")
        if label == "Gain" then gain = index end
    end
    assert(gain, "Missing host Gain parameter")
    for _, name in ipairs({"dry", "wet", "unity"}) do
        reaper.TrackFX_SetEnabled(track, fx, name ~= "dry")
        if name == "unity" then
            assert(reaper.TrackFX_SetParamNormalized(track, fx, gain, 1), "Unable to set unity gain")
        end
        reaper.GetSetProjectInfo_String(0, "RENDER_PATTERN", name, true)
        reaper.Main_SaveProjectEx(0, dir .. "/" .. name .. ".rpp", 0)
    end
    reaper.TrackFX_SetParamNormalized(track, fx, gain, 0.5)
    if os.getenv("YUP_VIDEO_CAPTURE") == "yes" then
        reaper.TrackFX_Show(track, fx, 3)
    end
    signal("ready", path)
end

local ok, err = pcall(run)
if not ok then signal("error", err) end
