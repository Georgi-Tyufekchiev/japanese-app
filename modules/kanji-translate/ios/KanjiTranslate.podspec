Pod::Spec.new do |s|
  s.name           = 'KanjiTranslate'
  s.version        = '1.0.0'
  s.summary        = 'Translates Japanese song lines to English on the device (Apple Translation, iOS 26).'
  s.author         = ''
  s.homepage       = 'https://github.com/'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'
  # Weak: the framework only exists from iOS 17.4, and the code runs only on iOS 26.
  s.weak_frameworks = 'Translation'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
