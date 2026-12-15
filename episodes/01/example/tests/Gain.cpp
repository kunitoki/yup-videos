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

#include <yup_audio_processors/yup_audio_processors.h>
#include <iostream>

extern "C" yup::AudioProcessor* createPluginProcessor();

int main()
{
    std::unique_ptr<yup::AudioProcessor> processor (createPluginProcessor());
    auto gain = processor->getParameterByID ("gain");
    if (gain == nullptr || gain->getValue() != 0.5f)
    {
        std::cerr << "Missing Gain parameter or wrong default\n";
        return 1;
    }
    yup::MidiBuffer midi;
    yup::ParameterChangeBuffer changes;
    processor->prepareToPlay ({ 48000.0f, 512 });
    for (const int size : { 1, 17, 512 })
    {
        yup::AudioBuffer<float> audio (2, size);
        audio.clear();
        audio.setSample (0, 0, 0.75f);
        audio.setSample (1, size - 1, -0.25f);
        yup::AudioProcessContext<float> context { audio, midi, changes };
        processor->processBlock (context);
        for (int i = 0; i < size; ++i)
        {
            if (audio.getSample (0, i) != (i == 0 ? 0.375f : 0.0f)
                || audio.getSample (1, i) != (i == size - 1 ? -0.125f : 0.0f))
            {
                std::cerr << "Unexpected stereo output at sample " << i << " of " << size << '\n';
                return 1;
            }
        }
    }
    constexpr int rampSamples = 960;
    for (float value : { 1.0f, 0.0f, 0.25f })
    {
        const auto start = gain->getValue();
        gain->setNormalizedValue (value);
        int frame = 0;
        for (const int size : { 1, 17, 512, 512 })
        {
            yup::AudioBuffer<float> audio (2, size);
            yup::AudioProcessContext<float> context { audio, midi, changes };
            for (int i = 0; i < size; ++i)
            {
                audio.setSample (0, i, 0.5f);
                audio.setSample (1, i, -1.0f);
            }
            processor->processBlock (context);
            for (int i = 0; i < size; ++i)
            {
                const auto expected = start + (value - start) * std::min (++frame, rampSamples) / rampSamples;
                if (std::abs (audio.getSample (0, i) - 0.5f * expected) > 0.00002f
                    || std::abs (audio.getSample (1, i) + expected) > 0.00002f)
                {
                    std::cerr << "Unexpected gain ramp at frame " << frame << '\n';
                    return 1;
                }
            }
        }
    }
    std::cout << "Stereo gain verified: 1, 17 and 512 frames\n";
}
