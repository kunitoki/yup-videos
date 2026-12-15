/*
  ==============================================================================

   This file is part of the YUP library.
   Copyright (c) 2026 - kunitoki@gmail.com

   YUP is an open source library subject to open-source licensing.

   The code included in this file is provided under the terms of the ISC license
   http://www.isc.org/downloads/software-support-policy/isc-license. Permission
   to use, copy, modify, and/or distribute this software for any purpose with or
   without fee is hereby granted provided that the above copyright notice and
   this permission notice appear in all copies.

   YUP IS PROVIDED "AS IS" WITHOUT ANY WARRANTY, AND ALL WARRANTIES, WHETHER
   EXPRESSED OR IMPLIED, INCLUDING MERCHANTABILITY AND FITNESS FOR PURPOSE, ARE
   DISCLAIMED.

  ==============================================================================
*/

#include <yup_audio_gui/yup_audio_gui.h>

class StereoGain final : public yup::AudioProcessor
{
public:
    StereoGain()
        : yup::AudioProcessor ("StereoGain",
                               yup::AudioBusLayout (
                                   { yup::AudioBus ("Input", yup::AudioBus::Type::Audio, yup::AudioBus::Direction::Input, 2) },
                                   { yup::AudioBus ("Output", yup::AudioBus::Type::Audio, yup::AudioBus::Direction::Output, 2) }))
    {
        gain = yup::AudioParameterBuilder()
                   .withID ("gain")
                   .withName ("Gain")
                   .withHostID (1)
                   .withRange (0.0f, 1.0f)
                   .withDefault (0.5f)
                   .build();
        addParameter (gain);
    }

    void prepareToPlay (const yup::AudioSpec& spec) override
    {
        smoothedGain.reset (spec.sampleRate, 0.02);
        smoothedGain.setCurrentAndTargetValue (gain->getValue());
    }

    void releaseResources() override {}

    void processBlock (yup::AudioProcessContext<float>& context) override
    {
        smoothedGain.setTargetValue (gain->getValue());
        smoothedGain.applyGain (context.audio, context.audio.getNumSamples());
    }

    bool supportsDataTreeState() const noexcept override { return true; }

    yup::Result saveStateIntoDataTree (yup::DataTree& state) override
    {
        state = yup::DataTree ("StereoGain");
        state.beginTransaction().setProperty ("gain", gain->getValue());
        return yup::Result::ok();
    }

    yup::Result loadStateFromDataTree (const yup::DataTree& state) override
    {
        if (state.getType() != yup::Identifier ("StereoGain") || ! state.hasProperty ("gain"))
            return yup::Result::fail ("Invalid StereoGain state");

        gain->setValue (static_cast<float> (state.getProperty ("gain")));
        return yup::Result::ok();
    }

    int getCurrentPreset() const noexcept override { return 0; }
    void setCurrentPreset (int) noexcept override {}
    int getNumPresets() const override { return 0; }
    yup::String getPresetName (int) const override { return {}; }
    void setPresetName (int, yup::StringRef) override {}

    bool hasEditor() const override { return true; }

    yup::AudioProcessorEditor* createEditor() override
    {
        return new yup::GenericAudioProcessorEditor (*this);
    }

private:
    yup::AudioParameter::Ptr gain;
    yup::SmoothedValue<float> smoothedGain;
};

extern "C" yup::AudioProcessor* createPluginProcessor()
{
    return new StereoGain();
}
