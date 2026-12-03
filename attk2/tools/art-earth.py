"""Render Equal Earth terrain and hillshade from NASA Blue Marble topography."""
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates


def equal_earth_grid(width, height):
    x = (np.arange(width) + .5) * 1200 / width
    y = (np.arange(height) + .5) * 630 / height
    target = (315 - y) / 195
    a, b, c, d = 1.340264, -.081106, .000893, .003796
    limit = np.pi / 3
    maximum_y = limit * (a + b * limit**2 + c * limit**6 + d * limit**8)
    theta = np.clip(target, -maximum_y, maximum_y) / a
    for _ in range(8):
        slope = a + 3*b*theta**2 + 7*c*theta**6 + 9*d*theta**8
        theta -= (theta * (a + b*theta**2 + c*theta**6 + d*theta**8)
                  - np.clip(target, -maximum_y, maximum_y)) / slope
    slope = a + 3*b*theta**2 + 7*c*theta**6 + 9*d*theta**8
    scale = (np.sqrt(3)/2) * slope / np.cos(theta)
    longitude = np.degrees((x[None,:] - 600) / 195 * scale[:,None])
    latitude = np.degrees(np.arcsin(np.clip(np.sin(theta)/(np.sqrt(3)/2), -1, 1)))
    latitude = np.broadcast_to(latitude[:,None], longitude.shape)
    valid = (np.abs(longitude) <= 180) & (np.abs(target[:,None]) <= maximum_y)
    return longitude, latitude, valid


def blend(a, b, amount):
    weight = np.asarray(amount)[...,None]
    return np.asarray(a) * (1 - weight) + np.asarray(b) * weight


def terrain_colors(longitude, latitude, elevation):
    # Broad stylized climate zones, with rock and snow placed by elevation.
    dry = np.zeros_like(elevation)
    for x,y,rx,ry in [
        (14,24,35,8), (47,23,17,8), (67,35,21,9), (94,43,20,8),
        (133,-25,16,9), (-113,33,13,9), (-69,-23,6,12), (19,-25,13,8),
        (-69,-45,10,7), (112,43,10,6),
    ]:
        dry = np.maximum(dry, np.exp(-((longitude-x)/rx)**2-((latitude-y)/ry)**2))
    tropical = np.clip(1-np.abs(latitude)/45,0,1)
    lowland = np.clip(1-elevation*.012,0,1)
    ground = blend([116,138,83], [54,100,66], tropical*.68*lowland)
    ground = blend(ground, [192,156,96], np.clip(dry*1.24,0,1))
    height_tint = np.clip((elevation-28)/110,0,1)
    ground = blend(ground, [143,127,109], height_tint*.78)
    snowline = np.interp(np.abs(latitude),[0,27,45,61,78,90],[144,144,122,83,38,13])
    snow = np.clip((elevation-snowline)/37,0,1)
    return blend(ground,[231,234,222],snow*.86), snow


def render(source, destination):
    with Image.open(source) as source_image:
        if source_image.width != 2 * source_image.height:
            raise ValueError('Expected a 2:1 equirectangular topography raster.')
        w,h = source_image.size
        luminance = np.asarray(source_image.convert('L'),dtype=np.float32)
    longitude, latitude, valid = equal_earth_grid(2240,1176)
    coords = [np.clip((90-latitude)/180*h-.5,0,h-1),
              np.clip((180+longitude)/360*w-.5,0,w-1)]
    # The source encodes sea level as grayscale 12.
    elevation = np.maximum(0,map_coordinates(luminance,coords,order=1,mode='nearest')-12)
    elevation = np.where(valid,elevation,0)
    fine = gaussian_filter(elevation,.65)
    broad = gaussian_filter(elevation,2.75)
    dy, dx = np.gradient(fine*.74 + broad*.26)

    # Northwest illumination on a vertically exaggerated surface. Preserve
    # flat lowlands as a quiet backdrop and carry the same relief over all owners.
    dx *= .19
    dy *= .19
    light = (.50*dx + .50*dy + np.sqrt(.5)) / np.sqrt(1+dx*dx+dy*dy)
    contrast = light-np.sqrt(.5)
    ground, snow = terrain_colors(longitude,latitude,elevation)
    ground *= np.clip(1+contrast*1.13,.42,1.3)[...,None]
    shade = np.zeros((*elevation.shape,4),dtype=np.uint8)
    lit = contrast >= 0
    shade[...,:3] = np.where(lit[...,None],[255,239,204],[17,22,24])
    alpha = np.where(lit,np.clip(contrast*1.88,0,.54),np.clip(-contrast*1.15,0,.58))
    alpha = np.maximum(alpha,snow*.21*lit)
    shade[...,3] = np.round(np.where(valid,alpha,0)*255).astype(np.uint8)
    ground = np.where(valid[...,None],ground,[86,96,67])
    destination.mkdir(parents=True,exist_ok=True)
    Image.fromarray(np.uint8(np.clip(ground,0,255))).save(destination/'earth-terrain.webp',quality=86)
    Image.fromarray(shade).save(destination/'earth-hillshade.webp',quality=86,method=6)


if __name__ == '__main__':
    render(Path(sys.argv[1]),Path(sys.argv[2]))
