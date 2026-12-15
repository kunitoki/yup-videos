# Copyright (c) 2026 - kunitoki@gmail.com
cmake_minimum_required (VERSION 3.31)
include (cmake/yup_bootstrap.cmake)
project (${YUP_PROJECT_NAME} VERSION ${YUP_PROJECT_VERSION})
yup_bootstrap_dependencies()

yup_audio_plugin (
    TARGET_NAME ${PROJECT_NAME}
    TARGET_IDE_GROUP "Workshop"
    TARGET_VERSION ${PROJECT_VERSION}
    TARGET_APP_ID "${YUP_PROJECT_BUNDLE_ID}"
    TARGET_APP_NAMESPACE "audio.yup"
    TARGET_CXX_STANDARD 20
    PLUGIN_ID "${YUP_PLUGIN_BUNDLE_ID}"
    PLUGIN_NAME "${YUP_PLUGIN_NAME}"
    PLUGIN_VENDOR "${YUP_PROJECT_COMPANY}"
    PLUGIN_VERSION ${PROJECT_VERSION}
    PLUGIN_DESCRIPTION "${YUP_PLUGIN_DESCRIPTION}"
    PLUGIN_URL "${YUP_PROJECT_URL}"
    PLUGIN_IS_SYNTH OFF
    PLUGIN_IS_MONO OFF
    PLUGIN_CREATE_VST3 ON
    PLUGIN_CREATE_STANDALONE ON
    PLUGIN_COPY_AFTER_BUILD OFF
    MODULES ${YUP_PROJECT_MODULES})

target_sources (gain_shared PRIVATE src/StereoGain.cpp)
add_executable (gain_tests tests/Gain.cpp)
target_link_libraries (gain_tests PRIVATE gain_shared SDL3::SDL3-static)
target_compile_features (gain_tests PRIVATE cxx_std_20)
