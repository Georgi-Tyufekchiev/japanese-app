Pod::Spec.new do |s|
  s.name           = 'KanjiInput'
  s.version        = '1.0.0'
  s.summary        = 'Tells Apple Pencil from fingers, reads Japanese text in images (Vision), and recognises Japanese speech on the device (cards answered aloud).'
  s.author         = ''
  s.homepage       = 'https://github.com/'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'UIKit', 'Vision', 'AVFoundation', 'Speech'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
